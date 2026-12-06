import { GenericContainer, StartedTestContainer } from 'testcontainers';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    wiremock: { host: string; port: number };
  }
}

let container: StartedTestContainer;

export async function setup(project: TestProject) {
  container = await new GenericContainer('wiremock/wiremock')
    .withExposedPorts(8080)
    .withCommand(['--verbose', '--disable-banner'])
    .withResourcesQuota({ memory: 0.25 })
    .start();
  project.provide('wiremock', { host: container.getHost(), port: container.getMappedPort(8080) });
}

export async function teardown() {
  await container?.stop();
}
