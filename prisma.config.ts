import { definePrismaConfig } from "prisma/config";

export default definePrismaConfig({
  orm: {
    adapter: {
      create() {},
      familyId: "default",
      id: "default",
      kind: "adapter",
      targetId: "postgres",
      version: "1",
    },
    family: {
      create() {},
      emission() {},
      familyId: "default",
      id: "default",
      kind: "family",
      version: "1",
    },
    target: {
      create() {},
      emission() {},
      familyId: "default",
      id: "default",
      kind: "target",
      targetId: "postgres",
      version: "1",
    },
  },
  contract: {
    output: "./prisma/migrations",
  },
  skills: {
    agents: ["claude", "cursor", "agents", "devin"],
  },
});