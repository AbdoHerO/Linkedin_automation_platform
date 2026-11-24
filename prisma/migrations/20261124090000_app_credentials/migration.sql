-- CreateTable
CREATE TABLE "AppCredential" (
    "id" TEXT NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "valueEnc" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "hint" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppCredential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AppCredential_userId_idx" ON "AppCredential"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AppCredential_ownerKey_name_key" ON "AppCredential"("ownerKey", "name");

-- AddForeignKey
ALTER TABLE "AppCredential" ADD CONSTRAINT "AppCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

