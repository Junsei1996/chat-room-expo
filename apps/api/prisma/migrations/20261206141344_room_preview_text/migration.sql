-- Photo-only messages used to store an English "Sent an image" preview. The app now shows
-- a translated label when a room has activity but no preview text.
UPDATE "Room" SET "lastMessage" = NULL WHERE "lastMessage" = 'Sent an image';
