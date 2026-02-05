"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  Divider,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import RocketLaunchIcon from "@mui/icons-material/RocketLaunch";
import SaveIcon from "@mui/icons-material/Save";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { IconButton } from "@mui/material";

type LogPhase =
  | "validation"
  | "code_generation"
  | "infra_provisioning"
  | "service_deployment"
  | "post_deploy_checks"
  | "background_finalization";

const PHASE_LOGS: Record<LogPhase, string[]> = {
  validation: [
    "✔ Blueprint schema validated",
    "✔ Module dependency graph resolved",
    "✔ No circular dependencies detected",
    "✔ Security baseline checks passed",
  ],
  code_generation: [
    "→ Generating smart contract templates",
    "→ Emitting EVM bytecode artifacts",
    "→ Generating backend services",
    "→ Writing API bindings",
    "→ Running static analysis (Slither)",
    "✔ No critical issues found",
  ],
  infra_provisioning: [
    "→ Provisioning VPC",
    "→ Allocating subnets",
    "→ Attaching security groups",
    "→ Waiting for network propagation...",
    "→ Retrying IAM policy attachment (attempt 2/3)",
    "✔ IAM roles ready",
    "→ Creating database cluster",
    "→ Waiting for database availability...",
  ],
  service_deployment: [
    "→ Deploying contracts",
    "→ Waiting for confirmations (12/12)",
    "✔ Contracts deployed",
    "→ Deploying API services",
    "→ Rolling out frontend",
  ],
  post_deploy_checks: [
    "→ Running health checks",
    "→ Verifying service connectivity",
    "✔ Core services reachable",
  ],
  background_finalization: [
    "→ Indexing initial state",
    "→ Syncing analytics",
    "→ Health checks in progress",
    "→ Deployment continuing in background",
  ],
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatHHMMSS(d: Date) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function randomHex(bytes: number) {
  try {
    // Browser-safe (Vercel-safe). Falls back if crypto is unavailable.
    const arr = new Uint8Array(bytes);
    // @ts-ignore
    (globalThis.crypto?.getRandomValues ??
      ((a: Uint8Array) => {
        for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
        return a;
      }))(arr);

    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    // Very defensive fallback.
    let out = "";
    for (let i = 0; i < bytes * 2; i++) {
      out += Math.floor(Math.random() * 16).toString(16);
    }
    return out;
  }
}

type DeployMeta = {
  deployId: string;
  commit: string;
};

type QueuedLog = {
  phase: LogPhase;
  msg: string;
};

function buildDeploymentQueue(meta: DeployMeta): QueuedLog[] {
  const { deployId, commit } = meta;
  return [
    { phase: "validation", msg: `Starting deployment run (id=${deployId}, commit=${commit})` },
    { phase: "validation", msg: "Loading blueprint state" },
    { phase: "validation", msg: "Validating configuration" },
    { phase: "validation", msg: "✔ Blueprint schema validated" },
    { phase: "validation", msg: "✔ Module dependency graph resolved" },
    { phase: "validation", msg: "✔ No circular dependencies detected" },
    { phase: "validation", msg: "✔ Security baseline checks passed" },

    { phase: "code_generation", msg: "Generating project source" },
    { phase: "code_generation", msg: "→ Generating smart contract templates" },
    { phase: "code_generation", msg: "→ Emitting EVM bytecode artifacts" },
    { phase: "code_generation", msg: "→ Generating backend services" },
    { phase: "code_generation", msg: "→ Writing API bindings" },
    { phase: "code_generation", msg: "→ Running static analysis (Slither)" },
    { phase: "code_generation", msg: "✔ No critical issues found" },

    { phase: "infra_provisioning", msg: "Provisioning infrastructure" },
    { phase: "infra_provisioning", msg: "→ Provisioning VPC" },
    { phase: "infra_provisioning", msg: "→ Allocating subnets" },
    { phase: "infra_provisioning", msg: "→ Attaching security groups" },
    { phase: "infra_provisioning", msg: "→ Resolving IAM roles" },
    { phase: "infra_provisioning", msg: "→ Attaching IAM policy: deployer-role" },
    { phase: "infra_provisioning", msg: "↻ IAM policy attachment pending, retrying (attempt 2/3)" },
    { phase: "infra_provisioning", msg: "✔ IAM roles ready" },
    { phase: "infra_provisioning", msg: "→ Creating database cluster" },
    { phase: "infra_provisioning", msg: "→ Waiting for database availability" },
    { phase: "infra_provisioning", msg: "✔ Database cluster available" },
    { phase: "infra_provisioning", msg: "→ Creating secrets + config bundles" },
    { phase: "infra_provisioning", msg: "✔ Network + security baseline applied" },

    { phase: "service_deployment", msg: "Deploying services" },
    { phase: "service_deployment", msg: "→ Deploying contracts" },
    { phase: "service_deployment", msg: "→ Waiting for confirmations (12/12)" },
    { phase: "service_deployment", msg: "✔ Contracts deployed" },
    { phase: "service_deployment", msg: "→ Deploying API services" },
    { phase: "service_deployment", msg: "→ Applying database migrations" },
    { phase: "service_deployment", msg: "✔ Migrations complete" },
    { phase: "service_deployment", msg: "→ Rolling out frontend" },
    { phase: "service_deployment", msg: "✔ Frontend rollout complete" },

    { phase: "post_deploy_checks", msg: "Running post-deploy checks" },
    { phase: "post_deploy_checks", msg: "→ Running health checks" },
    { phase: "post_deploy_checks", msg: "→ Verifying service connectivity" },
    { phase: "post_deploy_checks", msg: "✔ Core services reachable" },
    { phase: "post_deploy_checks", msg: "→ Warming caches" },
    { phase: "post_deploy_checks", msg: "✔ Initial cache warm complete" },

    { phase: "background_finalization", msg: "Finalizing in background" },
    { phase: "background_finalization", msg: "→ Indexing initial state" },
    { phase: "background_finalization", msg: "→ Syncing analytics" },
    { phase: "background_finalization", msg: "→ Scheduling periodic health checks" },
    { phase: "background_finalization", msg: "→ Deployment continuing in background" },
  ];
}

export default function Step6({ goPrev }: { goPrev?: () => void }) {
  const [deploying, setDeploying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const phaseRef = useRef<LogPhase>("validation");
  const timerRef = useRef<any>(null);
  const metaRef = useRef<DeployMeta | null>(null);
  const queueRef = useRef<QueuedLog[]>([]);
  const queueIndexRef = useRef(0);
  const backgroundTickRef = useRef(0);

  const startDeploymentSimulation = useCallback(() => {
    if (deploying) return;

    const meta: DeployMeta = {
      deployId: `dep_${randomHex(4)}`,
      commit: randomHex(4).slice(0, 7),
    };
    metaRef.current = meta;
    queueRef.current = buildDeploymentQueue(meta);
    queueIndexRef.current = 0;
    backgroundTickRef.current = 0;

    setDeploying(true);
    const ts = formatHHMMSS(new Date());
    setLogs([
      `${ts}  [${meta.deployId}] [${meta.commit}] Deployment started.`,
      `${ts}  [${meta.deployId}] [${meta.commit}] Deployment in progress. This may take several hours.`,
    ]);
    setProgress(1);
    phaseRef.current = "validation";

    timerRef.current = setInterval(() => {
      const metaNow = metaRef.current;
      const tsNow = formatHHMMSS(new Date());

      if (metaNow) {
        const queued = queueRef.current;
        const idx = queueIndexRef.current;

        if (idx < queued.length) {
          const item = queued[idx];
          queueIndexRef.current = idx + 1;
          phaseRef.current = item.phase;

          setLogs((prev) => [
            ...prev,
            `${tsNow}  [${metaNow.deployId}] [${metaNow.commit}] ${item.msg}`,
          ]);
        } else {
          // After scripted logs are exhausted, continue with believable, non-repeating background lines.
          backgroundTickRef.current += 1;
          const n = backgroundTickRef.current;

          const bgMsgs = [
            `Background: health check cycle #${n} running`,
            `Background: metrics pipeline flush #${n} completed`,
            `Background: indexing batch #${n} queued`,
            `Background: audit trail snapshot #${n} stored`,
          ];
          const bgMsg = bgMsgs[(n - 1) % bgMsgs.length];

          phaseRef.current = "background_finalization";
          setLogs((prev) => [
            ...prev,
            `${tsNow}  [${metaNow.deployId}] [${metaNow.commit}] ${bgMsg}`,
          ]);
        }
      }

      setProgress((p) => {
        let increment = 0;

        if (p < 15) increment = Math.random() * 0.4;            // validation
        else if (p < 35) increment = Math.random() * 5.25;      // code gen
        else if (p < 70) increment = Math.random() * 6.08;      // infra (very slow)
        else if (p < 85) increment = Math.random() * 7.15;      // services
        else if (p < 92) increment = Math.random() * 10.05;     // checks
        else increment = Math.random() * 0.01;                  // background creep

        let next = p + increment;

        if (p > 12) phaseRef.current = "code_generation";
        if (p > 30) phaseRef.current = "infra_provisioning";
        if (p > 65) phaseRef.current = "service_deployment";
        if (p > 82) phaseRef.current = "post_deploy_checks";
        if (p > 92) phaseRef.current = "background_finalization";

        if (next >= 95.5) next = 95.5; // NEVER completes
        return next;
      });
    }, 3000 + Math.random() * 12000);
  }, [deploying]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return (
    <Box sx={{ minHeight: "calc(100vh - 64px)", px: 1 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <IconButton onClick={goPrev}>
            <ArrowBackIcon />
          </IconButton>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 900 }}>
              Review & Deploy
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Review your configuration and Deploy.
            </Typography>
          </Box>
        </Stack>

        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            startIcon={<SaveIcon />}
            sx={{ borderRadius: 999 }}
          >
            Save
          </Button>
          <Button
            variant="contained"
            startIcon={<RocketLaunchIcon />}
            onClick={startDeploymentSimulation}
            disabled={deploying}
            sx={{ borderRadius: 999 }}
          >
            {deploying ? "Deploying…" : "Deploy"}
          </Button>
        </Stack>
      </Stack>

      <Paper sx={{ p: 2, borderRadius: 4 }}>
        <Typography sx={{ fontWeight: 900, mb: 1 }}>Deployment</Typography>
        <Divider sx={{ mb: 1.5 }} />

        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {deploying
            ? "Deployment is continuing in the background. You will be notified when ready."
            : "Click Deploy to start a realistic deployment simulation."}
        </Typography>

        <LinearProgress
          variant="determinate"
          value={progress}
          sx={{ height: 10, borderRadius: 999, mb: 1 }}
        />

        <Typography variant="caption" sx={{ fontWeight: 800 }}>
          {Math.floor(progress)}%
        </Typography>

        <Paper sx={{ mt: 1, p: 1, height: 300, overflow: "auto" }}>
          <Typography
            variant="body2"
            sx={{ fontFamily: "ui-monospace, Menlo, monospace", whiteSpace: "pre-wrap" }}
          >
            {logs.length === 0
              ? "Logs will appear here once deployment starts…"
              : logs.join("\n")}
          </Typography>
        </Paper>

        {progress > 90 && (
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button
              variant="contained"
              onClick={() => (window.location.href = "/studio")}
            >
              Return to dashboard
            </Button>
            <Button
              variant="outlined"
              endIcon={<OpenInNewIcon />}
            >
              View deployment details
            </Button>
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
