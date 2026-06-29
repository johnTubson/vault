-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_walletId_reference_key" ON "JournalEntry"("walletId", "reference");
