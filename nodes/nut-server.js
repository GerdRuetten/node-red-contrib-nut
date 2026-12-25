// Configuration node: each read opens a fresh, bounded NUT session.
module.exports = function (RED) {
    "use strict";
    const { readVariables } = require("./nut-transport");

    function NutServerConfigNode(config) {
        RED.nodes.createNode(this, config);
        const node = this;
        const options = {
            host: config.host || "127.0.0.1",
            port: Number(config.port || 3493),
            useTls: !!config.useTls,
            username: node.credentials && node.credentials.username,
            password: node.credentials && node.credentials.password
        };
        const pending = new Map();
        const controller = new AbortController();
        // Coalesce overlapping reads of the same UPS; no command queue.
        node.listVariables = function (ups) {
            if (controller.signal.aborted) return Promise.reject(new Error("NUT config closed"));
            if (pending.has(ups)) return pending.get(ups);
            const task = readVariables(options, ups, controller.signal).finally(() => pending.delete(ups));
            pending.set(ups, task);
            return task;
        };
        node.on("close", function (done) {
            controller.abort();
            Promise.allSettled([...pending.values()]).then(() => done());
        });
    }

    RED.nodes.registerType("nut-server", NutServerConfigNode, {
        credentials: { username: { type: "text" }, password: { type: "password" } }
    });
};
