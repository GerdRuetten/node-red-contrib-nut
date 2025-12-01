module.exports = function (RED) {
    "use strict";

    const { NUTClient } = require("nut-client");

    const NS = "node-red-contrib-nut/nut-server";

    function NutServerConfigNode(config) {
        RED.nodes.createNode(this, config);
        const node = this;

        node.host = config.host || "127.0.0.1";
        node.port = Number(config.port || 3493);
        node.useTls = !!config.useTls;

        node.username = (this.credentials && this.credentials.username) || null;
        node.password = (this.credentials && this.credentials.password) || null;

        /** @type {NUTClient|null} */
        let client = null;

        node.getClient = async function () {
            if (client) {
                return client;
            }

            client = new NUTClient(node.host, node.port);

            if (node.useTls && client.startTLS) {
                await client.startTLS({
                    rejectUnauthorized: false
                });
            }

            if (node.username && node.password && client.login) {
                await client.login(node.username, node.password);
            }

            node.log(RED._(`${NS}:runtime.connected`, {
                host: node.host,
                port: node.port
            }));

            return client;
        };

        node.on("close", async function (done) {
            if (client && client.disconnect) {
                try {
                    await client.disconnect();
                } catch (e) {
                    node.warn(RED._(`${NS}:runtime.disconnectError`, {
                        error: String(e)
                    }));
                }
            }
            done();
        });
    }

    RED.nodes.registerType("nut-server", NutServerConfigNode, {
        credentials: {
            username: { type: "text" },
            password: { type: "password" }
        }
    });
};