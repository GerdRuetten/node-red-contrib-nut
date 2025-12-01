// nodes/nut-ups.js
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

        // UI: Sekunden, intern zusätzlich in Millisekunden
        node.intervalSec = Number(config.interval || 0);
        if (isNaN(node.intervalSec) || node.intervalSec < 0) {
            node.intervalSec = 0;
        }
        node.intervalMs = node.intervalSec * 1000;

        node.fetchOnDeploy = config.fetchOnDeploy !== false; // default: true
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

        async function fetchVariables() {
            const client = await node.server.getClient();

            const raw = await client.listVariables(node.upsName);
            const vars = {};

            if (!raw) {
                return vars;
            }

            // Objekt-Variante
            if (typeof raw === "object" && !Array.isArray(raw)) {
                if (raw.variables && typeof raw.variables === "object") {
                    Object.assign(vars, raw.variables);
                } else {
                    Object.assign(vars, raw);
                }
                return vars;
            }

            // Array-Variante zur Sicherheit
            if (Array.isArray(raw)) {
                for (const entry of raw) {
                    if (!entry) continue;

                    // { name: "ups.status", value: "OL" }
                    if (typeof entry === "object" && "name" in entry && "value" in entry) {
                        vars[entry.name] = entry.value;
                        continue;
                    }

                    // { variable: "ups.status", value: "OL" }
                    if (typeof entry === "object" && "variable" in entry && "value" in entry) {
                        vars[entry.variable] = entry.value;
                        continue;
                    }

                    // ["ups.status", "OL"]
                    if (Array.isArray(entry) && entry.length >= 2) {
                        vars[String(entry[0])] = entry[1];
                    }
                }
            }

            return vars;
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

                // Alle Events → immer Snapshot holen
                monitor.on("*", async (event, ...args) => {
                    try {
                        const vars = await fetchVariables();
                        await sendPayload(vars || {}, event);

                        node.status({
                            fill: "green",
                            shape: "dot",
                            text: RED._(`${NS}:runtime.status.event`, { event })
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
                });

                await monitor.start();

                // Initialer Snapshot (optional)
                if (node.fetchOnDeploy) {
                    try {
                        const vars = await fetchVariables();
                        await sendPayload(vars || {}, "INITIAL");
                    } catch (err) {
                        node.warn(RED._(`${NS}:runtime.error.pollFailed`, {
                            error: String(err)
                        }));
                    }
                }

                node.status({
                    fill: "green",
                    shape: "dot",
                    text: RED._(`${NS}:runtime.status.connected`, { ups: node.upsName })
                });

                // Optionaler Auto-Refresh auch im Monitor-Modus
                if (node.intervalMs > 0) {
                    const poll = async () => {
                        try {
                            const vars = await fetchVariables();
                            await sendPayload(vars || {}, "AUTO_REFRESH");
                            node.status({
                                fill: "green",
                                shape: "dot",
                                text: RED._(`${NS}:runtime.status.polling`, {
                                    interval: node.intervalSec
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

                    pollTimer = setInterval(poll, node.intervalMs);
                }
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
                // Verbindung vorab prüfen
                await node.server.getClient();

                const poll = async (labelEvent) => {
                    try {
                        const vars = await fetchVariables();
                        await sendPayload(vars || {}, labelEvent || null);

                        node.status({
                            fill: "green",
                            shape: "dot",
                            text: RED._(`${NS}:runtime.status.polling`, {
                                interval: node.intervalSec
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

                if (node.fetchOnDeploy) {
                    await poll("INITIAL");
                }

                if (node.intervalMs > 0) {
                    pollTimer = setInterval(() => poll(null), node.intervalMs);
                }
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

        // Manueller Poll (z.B. Inject)
        node.on("input", async function (msg, send, done) {
            send = send || function (m) { node.send(m); };

            try {
                const vars = await fetchVariables();
                await sendPayload(vars || {}, msg.event || "MANUAL");

                node.status({
                    fill: "green",
                    shape: "dot",
                    text: RED._(`${NS}:runtime.status.polling`, {
                        interval: node.intervalSec
                    })
                });

                if (done) done();
            } catch (err) {
                node.status({
                    fill: "red",
                    shape: "ring",
                    text: RED._(`${NS}:runtime.status.error`)
                });
                node.error(RED._(`${NS}:runtime.error.pollFailed`, {
                    error: String(err)
                }), msg);
                if (done) done(err);
            }
        });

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