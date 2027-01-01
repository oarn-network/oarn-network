const assert = require("node:assert/strict");
const { EventEmitter, once } = require("node:events");
const { readFileSync } = require("node:fs");
const { Readable } = require("node:stream");
const test = require("node:test");
const vm = require("node:vm");

test("the alerter drains Discord error responses", async () => {
  const bus = new EventEmitter();
  const pm2 = {
    connect: done => done(),
    launchBus: done => done(null, bus),
  };
  const response = Readable.from(['{"message":"rate limited"}']);
  response.statusCode = 429;
  const ended = once(response, "end");
  const https = {
    request: (_, onResponse) => Object.assign(new EventEmitter(), {
      write() {},
      end: () => onResponse(response),
    }),
  };
  const env = { DISCORD_ALERT_WEBHOOK: "https://example.invalid/alerts", WATCHED_APPS: "api" };
  const script = readFileSync(require.resolve("./pm2-discord-alert.js"), "utf8");
  vm.runInNewContext(script, {
    Buffer,
    process: Object.assign(new EventEmitter(), { env }),
    require: name => ({ pm2, https, url: require("node:url") })[name],
  });

  bus.emit("process:event", { event: "exit", process: { name: "api" } });
  assert.equal(response.readableFlowing, true);
  await ended;
});
