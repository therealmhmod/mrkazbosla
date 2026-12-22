CREATE TABLE "specialist_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"specialist_id" uuid NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"method" text NOT NULL,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"period_from" date,
	"period_to" date,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "specialist_payouts_amount_positive" CHECK ("specialist_payouts"."amount" > 0),
	CONSTRAINT "specialist_payouts_method_valid" CHECK ("specialist_payouts"."method" IN ('cash', 'vodafone_cash', 'instapay'))
);
--> statement-breakpoint
ALTER TABLE "specialist_payouts" ADD CONSTRAINT "specialist_payouts_specialist_id_specialists_id_fk" FOREIGN KEY ("specialist_id") REFERENCES "public"."specialists"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "specialist_payouts_specialist_paid_idx" ON "specialist_payouts" USING btree ("specialist_id","paid_at");