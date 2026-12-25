// UPS node: explicit polling, change detection and automatic recovery.
module.exports = function (RED) {
    "use strict";
    const NS = "node-red-contrib-nut/nut-ups";

    function NutUpsNode(config) {
        RED.nodes.createNode(this, config);
        const node = this;
        const server = RED.nodes.getNode(config.server);
        const ups = config.upsName || "ups";
        const monitor = (config.mode || "monitor") === "monitor";
        const interval = Math.max(0, Number(config.interval) || 0);
        const fetchOnDeploy = config.fetchOnDeploy !== false;
        const onlyOnChange = !!config.onlyOnChange;
        let previous = null, lastSent = null, failed = false, closed = false, timer;
        let active = null;
        let lastRefresh = Date.now();

        if (!server) {
            node.status({ fill: "red", shape: "ring", text: RED._(NS + ":runtime.status.noServer") });
            node.error(RED._(NS + ":runtime.error.noServerConfigured"));
            return;
        }

        function flags(status) {
            const values = (status || "").split(/\s+/);
            return {
                onBattery: status ? values.includes("OB") : null,
                lowBattery: status ? values.includes("LB") : null,
                online: status ? values.includes("OL") : null
            };
        }
        const stable = obj => JSON.stringify(Object.keys(obj).sort().map(key => [key, obj[key]]));
        function emit(vars, event, force = false, send = msg => node.send(msg)) {
            if (closed) return;
            const status = vars["ups.status"] || null;
            const json = stable(vars);
            if (!force && onlyOnChange && json === lastSent) return;
            lastSent = json;
            send({ topic: "nut/" + ups + "/status", payload: {
                ups, status, ...flags(status), variables: vars,
                event: event || null, timestamp: new Date().toISOString()
            }});
        }
        function healthy(event) {
            node.status({ fill: "green", shape: "dot", text: RED._(NS + (
                monitor ? ":runtime.status.event" : ":runtime.status.polling"), { event, interval }) });
        }
        function read() {
            if (!active) active = server.listVariables(ups).finally(() => { active = null; });
            return active;
        }
        function fault(err) {
            if (closed) return;
            node.status({ fill: "red", shape: "ring", text: RED._(NS + ":runtime.status.error") });
            if (!failed) {
                node.warn(RED._(NS + ":runtime.error.pollFailed", { error: String(err) }));
                if (monitor && previous) emit({}, "NOCOMM", true);
            }
            failed = true;
        }

        async function poll(label, manual = false, send) {
            try {
                const vars = await read();
                if (closed) return;
                const recovered = failed;
                const old = previous;
                failed = false;
                previous = vars;
                healthy(recovered ? "COMMOK" : label || "POLL");
                if (manual) {
                    // Manual triggers must produce a fresh sample even if values are identical.
                    emit(vars, label || "MANUAL", true, send);
                } else if (recovered) {
                    emit(vars, "COMMOK", true);
                } else if (!monitor || label === "INITIAL") {
                    emit(vars, label, label === "INITIAL");
                } else if (old && stable(old) !== stable(vars)) {
                    const oldFlags = flags(old["ups.status"]), newFlags = flags(vars["ups.status"]);
                    const events = [];
                    if (!oldFlags.onBattery && newFlags.onBattery) events.push("ONBATT");
                    if (!oldFlags.online && newFlags.online) events.push("ONLINE");
                    if (!oldFlags.lowBattery && newFlags.lowBattery) events.push("LOWBATT");
                    const oldStatus = old["ups.status"].split(/\s+/);
                    const newStatus = vars["ups.status"].split(/\s+/);
                    for (const [flag, enter, leave] of [
                        ["RB", "REPLBATT", null], ["FSD", "FSD", null],
                        ["CAL", "CAL", "NOTCAL"], ["OFF", "OFF", "NOTOFF"],
                        ["BYPASS", "BYPASS", "NOTBYPASS"]
                    ]) {
                        if (newStatus.includes(flag) && !oldStatus.includes(flag)) events.push(enter);
                        if (leave && oldStatus.includes(flag) && !newStatus.includes(flag)) events.push(leave);
                    }
                    if (old["battery.charge"] !== vars["battery.charge"]) events.push("BATTERY_CHARGE");
                    if (old["battery.runtime"] !== vars["battery.runtime"]) events.push("BATTERY_RUNTIME");
                    events.push("VARIABLE_CHANGED", "VARIABLES_CHANGED");
                    for (const event of events) emit(vars, event, true);
                } else if (label === "AUTO_REFRESH") {
                    emit(vars, label);
                }
            } catch (err) {
                fault(err);
                if (manual) throw err;
            }
        }
        // No timer overlap. Monitor polls at least every 60 s and recovers on next read.
        const ms = monitor ? Math.min(60, interval || 60) * 1000 : interval * 1000;
        function schedule() {
            if (closed || !ms) return;
            timer = setTimeout(async () => {
                const refresh = monitor && interval && Date.now() - lastRefresh >= interval * 1000;
                if (refresh) lastRefresh = Date.now();
                await poll(refresh ? "AUTO_REFRESH" : null);
                schedule();
            }, ms);
        }
        (async () => {
            if (fetchOnDeploy) await poll("INITIAL");
            else if (monitor) {
                // Establish baseline silently, without violating fetchOnDeploy.
                try { previous = await read(); if (!closed) healthy("MONITOR"); } catch (err) { fault(err); }
            }
            schedule();
        })();
        node.on("input", async (msg, send, done) => {
            try {
                await poll(msg.event || "MANUAL", true, send || (m => node.send(m)));
                if (done) done();
            } catch (err) {
                if (done) done(err); else node.error(err, msg);
            }
        });
        node.on("close", function (done) {
            closed = true;
            clearTimeout(timer);
            done();
        });
    }
    RED.nodes.registerType("nut-ups", NutUpsNode);
};
