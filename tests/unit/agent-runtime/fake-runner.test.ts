import { FakeRunner } from '../../../src/infrastructure/agent-runtimes/fake/fake-runner';
import { agentRunnerContract } from './agent-runner-contract';

agentRunnerContract('FakeRunner', (scenario) => new FakeRunner(scenario));
