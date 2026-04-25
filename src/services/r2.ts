import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { config } from '../config.js'

const endpoint = `https://${config.r2.accountId}.r2.cloudflarestorage.com`

const client = new S3Client({
  region: 'auto',
  endpoint,
  credentials: {
    accessKeyId: config.r2.accessKeyId,
    secretAccessKey: config.r2.secretAccessKey,
  },
})

const extByMime: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export async function uploadImageToR2(
  buffer: Buffer,
  mimeType: string,
  objectKey: string,
): Promise<string> {
  const ext = extByMime[mimeType]
  if (!ext) throw new Error('Unsupported image type')

  const key = `${objectKey}.${ext}`

  await client.send(
    new PutObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    }),
  )

  return `${config.r2.publicUrl}/${key}`
}

export function extensionForMime(mimeType: string): string | undefined {
  return extByMime[mimeType]
}
