"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const setup = require("../nodes/nut-ups");

function create(config, listVariables) {
    let Ctor;
    const RED = {
        _: (key) => key,
        nodes: {
            createNode(node) {
                const emitter = new EventEmitter();
                node.on = emitter.on.bind(emitter);
                node.emit = emitter.emit.bind(emitter);
                node.messages = []; node.statuses = []; node.warnings = [];
                node.send = msg => node.messages.push(msg);
                node.status = status => node.statuses.push(status);
                node.warn = warning => node.warnings.push(warning);
                node.error = () => {};
            },
            getNode: () => ({listVariables}),
            registerType: (_, ctor) => { Ctor = ctor; }
        }
    };
    setup(RED);
    return new Ctor({upsName:"apc-1", mode:"poll", interval:0, fetchOnDeploy:false, onlyOnChange:true,...config});
}
const vars = {"ups.status":"OL","battery.charge":"100"};
const trigger = (node) => new Promise(resolve => node.emit("input", {}, node.send, resolve));
const stop = node => new Promise(resolve => node.emit("close", resolve));
test("manual identical samples always emitted, flags and topic compatible", async () => {
    const node=create({},async()=>vars);
    try {
        await trigger(node); await trigger(node);
        assert.equal(node.messages.length,2);
        const {payload,topic}=node.messages[0];
        assert.equal(topic,"nut/apc-1/status");
        assert.deepEqual({...payload,timestamp:undefined},{ups:"apc-1",status:"OL",onBattery:false,lowBattery:false,online:true,variables:vars,event:"MANUAL",timestamp:undefined});
    } finally { await stop(node); }
});
test("failed manual query does not emit a fake report; recovery is green", async () => {
    let n=0;
    const node=create({},async()=>{if (++n===1) throw Error("offline");return vars;});
    try {
        assert.match((await trigger(node)).message,/offline/);
        assert.equal(node.messages.length,0);
        assert.equal(node.statuses.at(-1).fill,"red");
        await trigger(node);
        assert.equal(node.messages.length,1);
        assert.equal(node.statuses.at(-1).fill,"green");
    } finally { await stop(node); }
});
test("monitor emits communication loss and subsequent recovery", async () => {
    let n=0;
    const node=create({mode:"monitor",interval:0.02,fetchOnDeploy:true},async()=>{
        if (++n===2) throw Error("disconnect");
        return vars;
    });
    try {
        const deadline=Date.now()+1000;
        while (!node.messages.some(m=>m.payload.event==="COMMOK") && Date.now()<deadline) {
            await new Promise(r=>setTimeout(r,10));
        }
        assert.deepEqual(node.messages.slice(0,3).map(m=>m.payload.event),["INITIAL","NOCOMM","COMMOK"]);
        assert.equal(node.messages[1].payload.status,null);
        assert.equal(node.messages[2].payload.status,"OL");
    } finally { await stop(node); }
});
