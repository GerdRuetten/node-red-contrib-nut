module.exports = function (RED) {
    "use strict";

    const { Monitor } = require("nut-client");

    const NS = "node-red-contrib-nut/nut-ups";

    function NutUpsNode(config) {
        RED.nodes.createNode(this, config);
        const node = this;

        node.server = RED.nodes.getNode(config.server);
        node.upsName = config.upsName || "ups";
        node.mode = config.mode || "monitor"; // "monitor" | "poll"
        node.interval = Number(config.interval || 5000); // ms
        node.onlyOnChange = !!config.onlyOnChange;

        if (!node.server) {
            node.status({
                fill: "red",
                shape: "ring",
                text: RED._(`${NS}:runtime.status.noServer`)
            });
            node.error(RED._(`${NS}:runtime.error.noServerConfigured`));
            return;
        }

        let monitor = null;
        let pollTimer = null;
        let lastPayloadJson = null;

        function buildFlags(status) {
            if (!status) {
                return {
                    onBattery: null,
                    lowBattery: null,
                    online: null
                };
            }
            return {
                onBattery: status.includes("OB"),
                lowBattery: status.includes("LB"),
                online: status.includes("OL")
            };
        }

        async function sendPayload(variables, event) {
            const status = variables["ups.status"] || null;
            const flags = buildFlags(status);

            const payload = {
                ups: node.upsName,
                status,
                ...flags,
                variables,
                event: event || null,
                timestamp: new Date().toISOString()
            };

            const json = JSON.stringify(payload);
            if (node.onlyOnChange && json === lastPayloadJson) {
                return;
            }
            lastPayloadJson = json;

            node.send({
                topic: `nut/${node.upsName}/status`,
                payload
            });
        }

        async function startMonitor() {
            try {
                const client = await node.server.getClient();
                monitor = new Monitor(client, node.upsName);

                monitor.on("*", async (event, vars) => {
                    await sendPayload(vars || {}, event);
                    node.status({
                        fill: "green",
                        shape: "dot",
                        text: RED._(`${NS}:runtime.status.event`, { event })
                    });
                });

                await monitor.start();

                node.status({
                    fill: "green",
                    shape: "dot",
                    text: RED._(`${NS}:runtime.status.connected`, { ups: node.upsName })
                });
            } catch (e) {
                node.status({
                    fill: "red",
                    shape: "ring",
                    text: RED._(`${NS}:runtime.status.error`)
                });
                node.error(RED._(`${NS}:runtime.error.connectionFailed`, {
                    error: String(e)
                }));
            }
        }

        async function startPolling() {
            try {
                const client = await node.server.getClient();

                const poll = async () => {
                    try {
                        const vars = await client.getUPS(node.upsName);
                        await sendPayload(vars || {}, null);

                        node.status({
                            fill: "green",
                            shape: "dot",
                            text: RED._(`${NS}:runtime.status.polling`, {
                                interval: node.interval
                            })
                        });
                    } catch (err) {
                        node.status({
                            fill: "red",
                            shape: "ring",
                            text: RED._(`${NS}:runtime.status.error`)
                        });
                        node.warn(RED._(`${NS}:runtime.error.pollFailed`, {
                            error: String(err)
                        }));
                    }
                };

                await poll();
                pollTimer = setInterval(poll, node.interval);
            } catch (e) {
                node.status({
                    fill: "red",
                    shape: "ring",
                    text: RED._(`${NS}:runtime.status.error`)
                });
                node.error(RED._(`${NS}:runtime.error.connectionFailed`, {
                    error: String(e)
                }));
            }
        }

        if (node.mode === "monitor") {
            startMonitor();
        } else {
            startPolling();
        }

        node.on("close", function (done) {
            if (pollTimer) {
                clearInterval(pollTimer);
            }
            if (monitor && monitor.stop) {
                monitor.stop().finally(done);
            } else {
                done();
            }
        });
    }

    RED.nodes.registerType("nut-ups", NutUpsNode);
};