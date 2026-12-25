import { test } from "node:test";
import * as assert from "node:assert/strict";
import {
    groupByProject,
    parseDockerPsOutput,
    parseHealth,
    parseLabels,
} from "../docker";

const sample = [
    JSON.stringify({
        ID: "a1b2c3d4e5f6789",
        Image: "postgres:16",
        Names: "exampleapp_postgres",
        State: "running",
        Status: "Up 3 hours (healthy)",
        Ports: "5432/tcp",
        RunningFor: "3 hours ago",
        Labels: "com.docker.compose.project=exampleapp,com.docker.compose.service=postgres",
    }),
    JSON.stringify({
        ID: "f0e1d2c3b4a5",
        Image: "example-bot:latest",
        Names: "example-bot-container",
        State: "exited",
        Status: "Exited (1) 2 days ago",
        Ports: "",
        RunningFor: "2 days ago",
        Labels: "",
    }),
    "",
    JSON.stringify({
        ID: "111222333444",
        Image: "nginx:latest",
        Names: "nginx-proxy-manager-app-1",
        State: "running",
        Status: "Up 5 minutes (health: starting)",
        Ports: "0.0.0.0:80->80/tcp, :::80->80/tcp",
        RunningFor: "5 minutes ago",
        Labels: "com.docker.compose.project=nginx-proxy-manager",
    }),
].join("\n");

test("parses NDJSON output and skips blank lines", () => {
    const containers = parseDockerPsOutput(sample);
    assert.equal(containers.length, 3);
    assert.equal(containers[0].name, "exampleapp_postgres");
    assert.equal(containers[0].id, "a1b2c3d4e5f6");
    assert.equal(containers[0].project, "exampleapp");
    assert.equal(containers[0].health, "healthy");
});

test("standalone containers have no project", () => {
    const containers = parseDockerPsOutput(sample);
    const standalone = containers.find(
        (c) => c.name === "example-bot-container",
    );
    assert.ok(standalone);
    assert.equal(standalone.project, null);
    assert.equal(standalone.health, "none");
});

test("health is read from the status text", () => {
    assert.equal(parseHealth("Up 1 minute (unhealthy)"), "unhealthy");
    assert.equal(parseHealth("Up 1 minute (health: starting)"), "starting");
    assert.equal(parseHealth("Up 1 minute"), "none");
});

test("labels parse into key/value pairs", () => {
    assert.deepEqual(parseLabels("a=1,b=two=parts"), {
        a: "1",
        b: "two=parts",
    });
    assert.deepEqual(parseLabels(undefined), {});
});

test("groups by project, sorted, with standalone last", () => {
    const groups = groupByProject(parseDockerPsOutput(sample));
    assert.deepEqual(
        groups.map((g) => g.project),
        ["exampleapp", "nginx-proxy-manager", null],
    );
});

test("malformed output throws instead of showing an empty list", () => {
    assert.throws(() => parseDockerPsOutput("not json"));
});
