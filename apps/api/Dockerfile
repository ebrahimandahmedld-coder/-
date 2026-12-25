FROM node:20-bookworm-slim
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN npm install --workspace apps/api --workspace packages/shared --include-workspace-root --no-audit --no-fund
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npx prisma generate --schema apps/api/prisma/schema.prisma
# تشغيل بمستخدم عادي بدل root: لو اختُرق التطبيق تبقى صلاحيات المهاجم محدودة
RUN chown -R node:node /app
USER node
EXPOSE 4000
# أول تشغيل: لو مفيش migrations يستخدم db push، وإلا migrate deploy
CMD ["sh", "-c", "if [ -d apps/api/prisma/migrations ]; then npx prisma migrate deploy --schema apps/api/prisma/schema.prisma; else npx prisma db push --skip-generate --schema apps/api/prisma/schema.prisma; fi && npm run start -w apps/api"]
