#!/usr/bin/env node
import { execSync } from "node:child_process";

const env = process.env;

function optional(name, fallback) {
  const value = env[name];
  if (value === undefined || value === "") {
    return fallback;
  }
  return value;
}

function required(name) {
  const value = env[name];
  if (value === undefined || value === "") {
    console.error(`${name} is required`);
    process.exit(2);
  }
  return value;
}

function currentBranch() {
  try {
    return execSync("git rev-parse --abbrev-ref HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "main";
  }
}

const projectKey = optional("ZADIG_PROJECT_KEY", "vibe-work");
const workflowKey = optional("ZADIG_WORKFLOW_KEY", "server01-build-deploy");
const buildJobName = optional("ZADIG_BUILD_JOB_NAME", "build-images");
const deployJobName = optional("ZADIG_DEPLOY_JOB_NAME", "deploy-server01");
const imageTag = optional("ZADIG_IMAGE_TAG", "server01-k8s");
const registry = optional(
  "ZADIG_REGISTRY",
  "crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com",
);
const codehostName = optional("ZADIG_CODEHOST_NAME", "github");
const repoNamespace = required("ZADIG_REPO_NAMESPACE");
const repoName = optional("ZADIG_REPO_NAME", "vibe_work");
const branch = optional("ZADIG_BRANCH", currentBranch());
const serviceName = optional("ZADIG_SERVICE_NAME", "vibe-work");
const serviceModules = optional(
  "ZADIG_SERVICE_MODULES",
  "control-plane,web,agent-dialog",
)
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

if (serviceModules.length === 0) {
  console.error("ZADIG_SERVICE_MODULES must contain at least one module");
  process.exit(2);
}

const repoInfo = [
  {
    codehost_name: codehostName,
    repo_namespace: repoNamespace,
    repo_name: repoName,
    branch,
  },
];

const serviceList = serviceModules.map((serviceModule) => ({
  service_name: serviceName,
  service_module: serviceModule,
  repo_info: repoInfo,
  inputs: [
    {
      key: "IMAGE_TAG",
      value: imageTag,
    },
  ],
}));

const payload = {
  project_key: projectKey,
  workflow_key: workflowKey,
  parameters: [
    {
      name: "IMAGE_TAG",
      type: "string",
      value: imageTag,
    },
  ],
  inputs: [
    {
      job_name: buildJobName,
      job_type: "zadig-build",
      parameters: {
        registry,
        service_list: serviceList,
      },
    },
    {
      job_name: deployJobName,
      job_type: "freestyle",
      parameters: {
        kv: [
          {
            key: "IMAGE_TAG",
            value: imageTag,
          },
        ],
      },
    },
  ],
};

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
