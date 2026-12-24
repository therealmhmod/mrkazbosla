/**
 * Regenerate the deterministic demo JSON files in `data/demo/` and sample
 * attachments in `data/demo/files/`. Never connects to Neon or Cloudflare.
 */
import { DEMO_SEED, writeDemoJsonFiles } from "../src/demo/seed-generator";

const dataset = writeDemoJsonFiles(undefined, DEMO_SEED);
console.log(
  `demo:seed ok (seed=${DEMO_SEED}) — ${dataset.specialists.length} specialists, ` +
    `${dataset.services.length} services, ${dataset.clients.length} clients, ` +
    `${dataset.appointments.length} appointments, ${dataset.payments.length} payments, ` +
    `${dataset.followups.length} followups, ${dataset.assessments.length} assessments, ` +
    `${dataset.payouts.length} payouts`,
);
