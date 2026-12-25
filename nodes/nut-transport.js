"use strict";

const net = require("node:net");
const tls = require("node:tls");

// A complete read-only transaction owns its socket and deadline.
// Never reuse a socket after an error, timeout or partial response.
function quote(value) {
    value = String(value);
    if (/[\r\n\0]/.test(value)) throw new Error("Invalid NUT argument");
    return '"' + value.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function tokens(line) {
    const result = [];
    let value = "", quoted = false, started = false, escaped = false;
    for (const c of line) {
        if (escaped) { value += c; escaped = false; started = true; continue; }
        if (c === "\\") { escaped = true; started = true; continue; }
        if (c === '"') { quoted = !quoted; started = true; continue; }
        if (!quoted && /\s/.test(c)) {
            if (started) result.push(value);
            value = ""; started = false;
        } else { value += c; started = true; }
    }
    if (quoted || escaped) throw new Error("Malformed NUT response");
    if (started) result.push(value);
    return result;
}

function readVariables(options, ups, signal) {
    return new Promise((resolve, reject) => {
        let socket, timer, phase = "connect", buffer = "", bytes = 0, finished = false;
        let vars = Object.create(null);
        const timeout = options.timeoutMs || 10000;
        const finish = (err, data) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            if (signal) signal.removeEventListener("abort", abort);
            if (socket) socket.destroy();
            if (err) reject(err); else resolve(data);
        };
        const abort = () => finish(new Error("NUT request cancelled"));
        const fail = err => finish(err instanceof Error ? err : new Error(String(err)));
        const send = (next, command) => {
            phase = next;
            socket.write(command + "\n");
        };
        const list = () => send("begin", "LIST VAR " + quote(ups));
        const authenticate = () => options.username
            ? send("username", "USERNAME " + quote(options.username)) : list();

        function handle(line) {
            const parts = tokens(line);
            if (parts[0] === "ERR") throw new Error("NUT " + (parts[1] || "ERR"));
            switch (phase) {
                case "starttls": {
                    if (line !== "OK STARTTLS" || buffer) throw new Error("Invalid STARTTLS response");
                    const plain = socket;
                    plain.removeListener("data", data);
                    socket = tls.connect({
                        socket: plain,
                        servername: net.isIP(options.host) ? undefined : options.host,
                        // Preserve the previous plugin's explicit compatibility policy.
                        rejectUnauthorized: false
                    });
                    attach(socket);
                    phase = "handshake";
                    socket.once("secureConnect", () => {
                        try { if (!finished) authenticate(); } catch (e) { fail(e); }
                    });
                    break;
                }
                case "username":
                    if (line !== "OK") throw new Error("NUT username rejected");
                    if (options.password) send("password", "PASSWORD " + quote(options.password));
                    else list();
                    break;
                case "password":
                    if (line !== "OK") throw new Error("NUT password rejected");
                    list();
                    break;
                case "begin":
                    if (parts.length !== 4 || parts.join(" ") !== "BEGIN LIST VAR " + ups)
                        throw new Error("Invalid LIST VAR beginning");
                    phase = "variables";
                    break;
                case "variables":
                    if (parts.length === 4 && parts.join(" ") === "END LIST VAR " + ups) {
                        if (!vars["ups.status"] || vars["ups.status"].trim() === "UNKNOWN")
                            throw new Error("NUT response has no valid UPS status");
                        finish(null, { ...vars });
                    } else if (parts.length === 4 && parts[0] === "VAR" && parts[1] === ups) {
                        vars[parts[2]] = parts[3];
                    } else throw new Error("Invalid LIST VAR entry");
                    break;
                default: throw new Error("Unexpected NUT response");
            }
        }
        function data(chunk) {
            try {
                bytes += Buffer.byteLength(chunk);
                if (bytes > 1024 * 1024) throw new Error("NUT response exceeds limit");
                buffer += chunk;
                let end;
                while (!finished && (end = buffer.indexOf("\n")) !== -1) {
                    const line = buffer.slice(0, end).replace(/\r$/, "");
                    buffer = buffer.slice(end + 1);
                    handle(line);
                }
            } catch (e) { fail(e); }
        }
        function attach(stream) {
            stream.setEncoding("utf8");
            stream.on("data", data);
            stream.on("error", fail);
            stream.on("close", () => {
                if (!finished && stream === socket) fail(new Error("NUT connection closed"));
            });
            stream.on("end", () => {
                if (!finished && stream === socket) fail(new Error("Incomplete NUT response"));
            });
        }
        if (signal && signal.aborted) return abort();
        if (signal) signal.addEventListener("abort", abort, { once: true });
        timer = setTimeout(() => fail(new Error("NUT request timed out")), timeout);
        try {
            socket = net.createConnection({host: options.host, port: options.port});
            attach(socket);
            socket.once("connect", () => {
                try {
                    if (finished) return;
                    if (options.useTls) send("starttls", "STARTTLS");
                    else authenticate();
                } catch (e) { fail(e); }
            });
        } catch (e) { fail(e); }
    });
}

module.exports = { readVariables };
