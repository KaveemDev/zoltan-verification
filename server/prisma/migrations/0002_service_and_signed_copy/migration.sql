ALTER TABLE `Agreement`
  MODIFY `packageType` ENUM('VISA', 'TRAVEL', 'BOTH', 'OTHER') NOT NULL,
  ADD COLUMN `customService` VARCHAR(120) NULL,
  ADD COLUMN `signedCopyTokenHash` VARCHAR(191) NULL,
  ADD COLUMN `signedCopySentAt` DATETIME(3) NULL,
  ADD COLUMN `signedCopyOpenedAt` DATETIME(3) NULL,
  ADD UNIQUE INDEX `Agreement_signedCopyTokenHash_key`(`signedCopyTokenHash`);
