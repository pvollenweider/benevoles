-- Tasks of a poste and their ticks, one per shift, without a name (#1928).
-- CreateTable
CREATE TABLE "PosteTask" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "roleName" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "PosteTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosteTaskTick" (
    "taskId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "tickedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosteTaskTick_pkey" PRIMARY KEY ("taskId","shiftId")
);

-- CreateIndex
CREATE INDEX "PosteTask_eventId_roleName_idx" ON "PosteTask"("eventId", "roleName");

-- CreateIndex
CREATE INDEX "PosteTaskTick_shiftId_idx" ON "PosteTaskTick"("shiftId");

-- CreateIndex
CREATE INDEX "PosteTaskTick_eventId_idx" ON "PosteTaskTick"("eventId");

-- AddForeignKey
ALTER TABLE "PosteTask" ADD CONSTRAINT "PosteTask_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosteTaskTick" ADD CONSTRAINT "PosteTaskTick_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "PosteTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosteTaskTick" ADD CONSTRAINT "PosteTaskTick_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosteTaskTick" ADD CONSTRAINT "PosteTaskTick_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

