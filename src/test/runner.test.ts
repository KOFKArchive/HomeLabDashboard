import { test } from "node:test";
import * as assert from "node:assert/strict";
import { isRunnerUnit, parseListUnits, parseShowOutput } from "../runner";

test("recognises GitHub runner unit names only", () => {
    assert.equal(
        isRunnerUnit("actions.runner.KOFKArchive.kofkhomeserver.service"),
        true,
    );
    assert.equal(isRunnerUnit("docker.service"), false);
    assert.equal(isRunnerUnit("actions.runner.service"), false);
    assert.equal(isRunnerUnit("actions.runner.x.y.service; rm -rf /"), false);
});

test("parses systemctl show output", () => {
    const props = parseShowOutput(
        [
            "ActiveState=active",
            "SubState=running",
            "ActiveEnterTimestamp=Thu 2026-12-25 10:00:00 GMT",
        ].join("\n"),
    );
    assert.equal(props.ActiveState, "active");
    assert.equal(props.SubState, "running");
    assert.equal(props.ActiveEnterTimestamp, "Thu 2026-12-25 10:00:00 GMT");
});

test("ActiveEnterTimestamp can be empty when the unit never started", () => {
    const props = parseShowOutput(
        "ActiveState=inactive\nActiveEnterTimestamp=\n",
    );
    assert.equal(props.ActiveState, "inactive");
    assert.equal(props.ActiveEnterTimestamp, "");
});

test("finds runner units in list-units output and ignores others", () => {
    const output = [
        "actions.runner.KOFKArchive.kofkhomeserver.service loaded inactive dead GitHub Actions Runner (KOFKArchive.kofkhomeserver)",
        "docker.service loaded active running Docker",
        "",
    ].join("\n");
    assert.deepEqual(parseListUnits(output), [
        "actions.runner.KOFKArchive.kofkhomeserver.service",
    ]);
});
