-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "showBirthday" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "company_profile" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "legalName" VARCHAR(160) NOT NULL,
    "shortName" VARCHAR(60) NOT NULL,
    "addressLine1" VARCHAR(160) NOT NULL,
    "addressLine2" VARCHAR(160),
    "city" VARCHAR(80) NOT NULL,
    "state" VARCHAR(80) NOT NULL,
    "postalCode" VARCHAR(10) NOT NULL,
    "pan" VARCHAR(10),
    "tan" VARCHAR(10),
    "pfEstablishment" VARCHAR(30),
    "esiEmployerCode" VARCHAR(17),
    "financialYearStart" INTEGER NOT NULL DEFAULT 4,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_profile_pkey" PRIMARY KEY ("id")
);
