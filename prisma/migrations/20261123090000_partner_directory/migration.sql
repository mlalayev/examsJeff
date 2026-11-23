-- CreateTable
CREATE TABLE "PartnerProfile" (
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PARTNER',
    "organization" TEXT NOT NULL,

    CONSTRAINT "PartnerProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PartnerPlacement" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "university" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PartnerPlacement_partnerId_idx" ON "PartnerPlacement"("partnerId");

-- CreateIndex
CREATE INDEX "PartnerPlacement_studentId_idx" ON "PartnerPlacement"("studentId");

-- AddForeignKey
ALTER TABLE "PartnerProfile" ADD CONSTRAINT "PartnerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerPlacement" ADD CONSTRAINT "PartnerPlacement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "PartnerProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerPlacement" ADD CONSTRAINT "PartnerPlacement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
