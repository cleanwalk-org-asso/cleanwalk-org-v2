import { FastifyRequest, FastifyReply } from 'fastify';
import sharp from 'sharp';
import { randomUUID } from 'crypto';

type MultipartField = { value: string };

function isFormField(part: unknown): part is MultipartField {
  return typeof part === 'object' && part !== null && 'value' in part && typeof (part as any).value === 'string';
}

export async function uploadFileController(request: FastifyRequest, reply: FastifyReply) {
  const file = await request.file();
  if (!file) {
    return reply.status(400).send({ error: "Aucun fichier n'a été envoyé" });
  }

  if (!file.mimetype.startsWith('image/')) {
    return reply.status(400).send({ error: "Le fichier doit être une image" });
  }

  let buffer: Buffer;
  try {
    buffer = await file.toBuffer();
  } catch (err) {
    if (err instanceof request.server.multipartErrors.RequestFileTooLargeError) {
      return reply.status(413).send({ error: "L'image dépasse 10 Mo" });
    }
    throw err;
  }

  // Traitement de l'image : conversion WebP + resize
  let processedBuffer: Buffer;
  try {
    processedBuffer = await sharp(buffer)
      .rotate() // applique l'orientation EXIF des photos de téléphone avant de la retirer
      .resize(1200, 800, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    return reply.status(400).send({ error: "Image illisible ou format non pris en charge" });
  }

  // Récupération du champ "folder" (optionnel)
  let folder = '';
  const rawField = file.fields?.folder;
  const field = Array.isArray(rawField) ? rawField[0] : rawField;

  if (field && isFormField(field)) {
    folder = field.value.trim().replace(/^\/+|\/+$/g, '');
  }

  const filename = `${randomUUID()}.webp`;
  const key = folder ? `${folder}/${filename}` : filename;

  const bucket = process.env.S3_BUCKET!;
  const baseUrl = process.env.S3_PUBLIC_URL!;

  try {
    await request.server.s3PutObject({
      bucket,
      key,
      body: processedBuffer,
      contentType: 'image/webp',
    });

    const url = `${baseUrl}/${key}`;
    return reply.send({
      message: "Upload réussi",
      filename,
      url,
    });
  } catch (err) {
    request.log.error(err);
    return reply.status(500).send({ error: "Erreur lors de l'upload" });
  }
}
