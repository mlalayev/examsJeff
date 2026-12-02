ALTER TABLE "exam_integrity" ADD COLUMN IF NOT EXISTS "violationCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "exam_integrity" ADD COLUMN IF NOT EXISTS "warningPending" BOOLEAN NOT NULL DEFAULT false;
UPDATE "exam_integrity" i SET "policyVersion" = 3 FROM "attempts" a WHERE a.id = i."attemptId" AND a.status = 'IN_PROGRESS' AND i.state IN ('PENDING', 'ACTIVE');
