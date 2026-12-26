CREATE TABLE `DashboardChat` (
    `id` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `replyCode` VARCHAR(16) NOT NULL,

    UNIQUE INDEX `DashboardChat_customerId_key`(`customerId`),
    UNIQUE INDEX `DashboardChat_replyCode_key`(`replyCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `DashboardChatMessage` (
    `id` VARCHAR(191) NOT NULL,
    `chatId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NULL,
    `fromTeam` BOOLEAN NOT NULL DEFAULT false,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `DashboardChatMessage_providerId_key`(`providerId`),
    INDEX `DashboardChatMessage_chatId_createdAt_idx`(`chatId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `DashboardChatMessage` ADD CONSTRAINT `DashboardChatMessage_chatId_fkey` FOREIGN KEY (`chatId`) REFERENCES `DashboardChat`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
