import { FastifyInstance } from "fastify";
import { 
  getArticleById, 
  getAllArticles, 
  createArticle, 
  updateArticle, 
  deleteArticle 
} from "../controllers/article.controller.js";
import {
  listMyArticles,
  getMyArticle,
  createMyArticle,
  updateMyArticle,
  submitMyArticle,
  withdrawMyArticle,
  discardMyArticleRevision,
  deleteMyArticle,
} from "../controllers/myArticle.controller.js";
import {
  CreateArticleSchema,
  UpdateArticleSchema,
  ArticleParamsSchema,
  MyArticleInputSchema,
  MyArticleSummarySchema,
  MyArticleDetailSchema,
} from "../schemas/article.schema.js";
import { Type } from "@sinclair/typebox";

export async function articleRoutes(fastify: FastifyInstance) {
  // « Mes articles » : articles de la personne connectée, envoyés ensuite aux admins pour
  // validation. Routes statiques : Fastify les sert avant /articles/:articleId.
  const mine = { preHandler: [fastify.authenticate] };
  const detail = { 200: MyArticleDetailSchema };

  fastify.get('/mine', { ...mine, schema: { response: { 200: Type.Array(MyArticleSummarySchema) } } }, listMyArticles);
  fastify.post('/mine', { ...mine, schema: { body: MyArticleInputSchema, response: { 201: MyArticleDetailSchema } } }, createMyArticle);
  fastify.get('/mine/:articleId', { ...mine, schema: { params: ArticleParamsSchema, response: detail } }, getMyArticle);
  fastify.put('/mine/:articleId', { ...mine, schema: { params: ArticleParamsSchema, body: MyArticleInputSchema, response: detail } }, updateMyArticle);
  fastify.post('/mine/:articleId/submit', { ...mine, schema: { params: ArticleParamsSchema, response: detail } }, submitMyArticle);
  fastify.post('/mine/:articleId/withdraw', { ...mine, schema: { params: ArticleParamsSchema, response: detail } }, withdrawMyArticle);
  fastify.delete('/mine/:articleId/revision', { ...mine, schema: { params: ArticleParamsSchema, response: detail } }, discardMyArticleRevision);
  fastify.delete('/mine/:articleId', { ...mine, schema: { params: ArticleParamsSchema } }, deleteMyArticle);

  // GET /articles/:articleId
  fastify.get('/:articleId', {
    schema: {
      params: ArticleParamsSchema
    }
  }, getArticleById);

  // GET /articles
  fastify.get('', getAllArticles);

  // POST /articles
  fastify.post('', {
    preHandler: [fastify.requireAdmin],
    schema: {
      body: CreateArticleSchema
    }
  }, createArticle);

  // PUT /articles/:articleId
  fastify.put('/:articleId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      params: ArticleParamsSchema,
      body: UpdateArticleSchema
    }
  }, updateArticle);

  // DELETE /articles/:articleId
  fastify.delete('/:articleId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      params: ArticleParamsSchema
    }
  }, deleteArticle);
}
