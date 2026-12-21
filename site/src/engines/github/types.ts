/**
 * The state of the simulated GitHub side of a remote repository (`Repo.hub` of the repository the session holds as
 * `origin`). Plain JSON, like the Git model, so a session can be cloned and compared in tests.
 */

import type { TriggerEvent } from './actions';

export type Role = 'read' | 'write' | 'admin';

export interface Review {
  user: string;
  state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED';
  sha: string;
  body: string;
}

export interface Comment {
  user: string;
  body: string;
}

export interface Issue {
  n: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  author: string;
  labels: string[];
  assignees: string[];
  comments: Comment[];
  /** the pull request that closed it, when a merged PR said "Closes #n" */
  closedBy: number | null;
}

export interface ProtectionRule {
  /** branch name or a glob such as `release/*` */
  pattern: string;
  requirePr: boolean;
  approvals: number;
  codeowners: boolean;
  dismissStale: boolean;
  checks: string[];
  strict: boolean;
  enforceAdmins: boolean;
  linear: boolean;
  allowForce: boolean;
  allowDelete: boolean;
}

export interface EnvSettings {
  reviewers: string[];
  /** deployment branch rules (globs); empty = any branch */
  branches: string[];
  secrets: string[];
}

export interface StepRun {
  name: string;
  conclusion: 'success' | 'failure' | 'skipped' | 'cancelled';
  log: string[];
}

export interface JobRun {
  id: string;
  name: string;
  needs: string[];
  status: 'completed' | 'waiting';
  conclusion: 'success' | 'failure' | 'skipped' | 'cancelled' | 'waiting';
  steps: StepRun[];
  /** the environment the job deploys to, when any */
  environment: string | null;
  outputs: Record<string, string>;
}

export interface Run {
  id: number;
  workflow: string;
  path: string;
  event: string;
  branch: string;
  sha: string;
  actor: string;
  title: string;
  status: 'completed' | 'waiting';
  conclusion: 'success' | 'failure' | 'cancelled' | 'waiting';
  jobs: JobRun[];
  artifacts: string[];
  /** environments the reviewers approved for this run */
  approved: string[];
  concurrencyGroup: string | null;
  /** inputs of a workflow_dispatch */
  inputs: Record<string, string>;
  /** the pull request this run belongs to, when it came from a pull_request event */
  pr: number | null;
  /** why the run could not start (an invalid workflow file), otherwise empty */
  note: string;
  /** the event that started the run: an approval or a rerun continues with the same one */
  trigger: TriggerEvent;
}

export interface Release {
  tag: string;
  title: string;
  notes: string;
  prerelease: boolean;
  draft: boolean;
  target: string;
  author: string;
}

export interface Hub {
  owner: string;
  name: string;
  /** who the learner is (the `user.name` of the local repository when the hub was created) */
  me: string;
  roles: Record<string, Role>;
  teams: Record<string, string[]>;
  labels: Record<string, { color: string; description: string }>;
  issues: Issue[];
  rules: ProtectionRule[];
  secrets: string[];
  vars: Record<string, string>;
  envs: Record<string, EnvSettings>;
  runs: Run[];
  releases: Release[];
  /** saved caches: key -> true */
  cache: Record<string, true>;
  /** branch -> the commit for which the push event was already handled */
  seen: Record<string, string>;
  seenTags: Record<string, string>;
  /** PR number -> the head commit for which pull_request runs were already started */
  seenPr: Record<number, string>;
  /** the `.github/dependabot.yml` bumps already opened */
  nextRun: number;
}

export interface Diagnostic {
  severity: 'error' | 'warning';
  line: number;
  rule: string;
  message: string;
}
