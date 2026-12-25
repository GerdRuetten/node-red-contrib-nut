"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const { readVariables } = require("../nodes/nut-transport");

async function fixture(t, onLine) {
    const sockets = new Set();
    const server = net.createServer(s => {
        sockets.add(s);
        s.on("close", () => sockets.delete(s));
        s.on("error", () => {});
        let buffer = "";
        s.on("data", data => {
            buffer += data.toString();
            let index;
            while ((index = buffer.indexOf("\n")) >= 0) {
                const line = buffer.slice(0, index);
                buffer = buffer.slice(index + 1);
                onLine(s, line);
            }
        });
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => { for (const s of sockets) s.destroy(); return new Promise(r => server.close(r)); });
    return {host:"127.0.0.1",port:server.address().port,timeoutMs: 300};
}
const response = 'BEGIN LIST VAR apc-1\nVAR apc-1 ups.status "OL"\nVAR apc-1 battery.charge "100"\nVAR apc-1 device.model "APC \\"Test\\""\nEND LIST VAR apc-1\n';
test("fragmented LIST with escaped quote and spaces", async t => {
    const opt = await fixture(t, (s, line) => {
        assert.equal(line, 'LIST VAR "apc-1"');
        s.write(response.slice(0, 7));
        setTimeout(() => { if (!s.destroyed) s.write(response.slice(7, -3)); }, 5);
        setTimeout(() => { if (!s.destroyed) s.write(response.slice(-3)); }, 10);
    });
    assert.deepEqual(await readVariables(opt,"apc-1"), {"ups.status":"OL","battery.charge":"100","device.model":'APC "Test"'});
});
test("disconnect mid-response and next fresh read", async t => {
    let calls=0;
    const opt = await fixture(t,(s) => {
        if (++calls===1) s.end("BEGIN LIST VAR apc-1\n");
        else s.end(response);
    });
    await assert.rejects(readVariables(opt,"apc-1"), /Incomplete|closed/);
    assert.equal((await readVariables(opt,"apc-1"))["ups.status"],"OL");
});
test("stalled response cannot block next request", async t => {
    let calls=0;
    const opt=await fixture(t,s=>{ if (++calls>1) s.end(response); });
    await assert.rejects(readVariables(opt,"apc-1"), /timed out/);
    assert.equal((await readVariables(opt,"apc-1"))["battery.charge"],"100");
});
test("NUT error is not valid status",async t=>{
    const opt=await fixture(t,s=>s.end("ERR DATA-STALE\n"));
    await assert.rejects(readVariables(opt,"apc-1"),/DATA-STALE/);
});
test("authentication precedes read", async t=>{
    const commands=[];
    const opt=await fixture(t,(s,line)=>{
        commands.push(line);
        if (commands.length<3) s.write("OK\n"); else s.end(response);
    });
    await readVariables({...opt, username:"test",password:"secret"},"apc-1");
    assert.deepEqual(commands,['USERNAME "test"','PASSWORD "secret"','LIST VAR "apc-1"']);
});
test("cancellation and missing status",async t=>{
    const opt=await fixture(t,s=>s.end("BEGIN LIST VAR apc-1\nEND LIST VAR apc-1\n"));
    await assert.rejects(readVariables(opt,"apc-1"), /no valid UPS status/);
    const c=new AbortController(); c.abort();
    await assert.rejects(readVariables(opt,"apc-1",c.signal), /cancelled/);
});
