-- AlterTable
ALTER TABLE "users" ADD COLUMN     "avatar" BYTEA;

-- CreateTable
CREATE TABLE "user_genres" (
    "user_id" UUID NOT NULL,
    "genre_id" UUID NOT NULL,

    CONSTRAINT "user_genres_pkey" PRIMARY KEY ("user_id","genre_id")
);

-- CreateIndex
CREATE INDEX "user_genres_genre_id_idx" ON "user_genres"("genre_id");

-- AddForeignKey
ALTER TABLE "user_genres" ADD CONSTRAINT "user_genres_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_genres" ADD CONSTRAINT "user_genres_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
