ALTER TABLE `AgreementTemplate`
  ADD COLUMN `documentType` ENUM('AGREEMENT', 'SATISFACTION_LETTER') NOT NULL DEFAULT 'AGREEMENT';

ALTER TABLE `Agreement`
  ADD COLUMN `documentType` ENUM('AGREEMENT', 'SATISFACTION_LETTER') NOT NULL DEFAULT 'AGREEMENT',
  ADD COLUMN `parentAgreementId` VARCHAR(191) NULL,
  ADD COLUMN `passportNumber` VARCHAR(80) NULL,
  ADD COLUMN `place` VARCHAR(120) NULL,
  ADD INDEX `Agreement_documentType_createdAt_idx`(`documentType`, `createdAt`),
  ADD INDEX `Agreement_parentAgreementId_idx`(`parentAgreementId`),
  ADD CONSTRAINT `Agreement_parentAgreementId_fkey` FOREIGN KEY (`parentAgreementId`) REFERENCES `Agreement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
