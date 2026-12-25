"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const tls = require("node:tls");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { readVariables } = require("../nodes/nut-transport");

const opensslAvailable = spawnSync("openssl", ["version"], { stdio: "ignore" }).status === 0;
test("STARTTLS upgrade and authentication before a read", {
    skip: !opensslAvailable && "OpenSSL is required to generate a temporary test certificate"
}, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nut-starttls-"));
    const sockets = new Set(), commands = [];
    let server;
    try {
        const key = path.join(dir, "key.pem"), cert = path.join(dir, "cert.pem");
        execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
            "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=localhost"], { stdio: "ignore" });
        const context = tls.createSecureContext({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) });
        function track(socket) {
            sockets.add(socket);
            socket.on("close", () => sockets.delete(socket));
            socket.on("error", () => {});
        }
        let starttlsRequest = "";
        server = net.createServer(socket => {
            track(socket);
            let hello = "";
            const onData = chunk => {
                hello += chunk.toString();
                if (!hello.includes("\n")) return;
                starttlsRequest = hello;
                socket.removeListener("data", onData);
                socket.write("OK STARTTLS\n");
                const secure = new tls.TLSSocket(socket, { isServer: true, secureContext: context });
                track(secure);
                secure.setEncoding("utf8");
                let buffer = "";
                secure.on("data", chunk => {
                    buffer += chunk;
                    let index;
                    while ((index = buffer.indexOf("\n")) !== -1) {
                        const line = buffer.slice(0, index);
                        buffer = buffer.slice(index + 1);
                        commands.push(line);
                        if (line.startsWith("USERNAME ") || line.startsWith("PASSWORD ")) {
                            secure.write("OK\n");
                        } else {
                            secure.write('BEGIN LIST VAR apc-1\nVAR apc-1 ups.status "OL"\nEND LIST VAR apc-1\n');
                        }
                    }
                });
            };
            socket.on("data", onData);
        });
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });
        const result = await readVariables({
            host: "127.0.0.1", port: server.address().port, useTls: true,
            username: "test", password: "test", timeoutMs: 3000
        }, "apc-1");
        assert.deepEqual(result, { "ups.status": "OL" });
        assert.equal(starttlsRequest, "STARTTLS\n");
        assert.deepEqual(commands, ['USERNAME "test"', 'PASSWORD "test"', 'LIST VAR "apc-1"']);
    } finally {
        for (const socket of sockets) socket.destroy();
        if (server && server.listening) await new Promise(resolve => server.close(resolve));
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
