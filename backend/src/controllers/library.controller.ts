import type { Request, Response } from "express";
import { libraryGameIdParamSchema, libraryQuerySchema, addLibraryGameSchema, updateLibraryGameSchema } from "../validation/library.schemas.js";
import { libraryService, type LibraryService } from "../services/library.service.js";
import { AppError } from "../utils/app-error.js";
import { sendSuccess } from "../utils/api-response.js";

function authenticatedUserId(req: Request): string {
  if (!req.authUser) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  return req.authUser.id;
}

export function createLibraryController(service: LibraryService = libraryService) {
  return {
    async addGame(req: Request, res: Response) {
      const input = addLibraryGameSchema.parse(req.body);
      const entry = await service.addGame(authenticatedUserId(req), input);
      return sendSuccess(res, 201, { entry });
    },

    async getLibrary(req: Request, res: Response) {
      const query = libraryQuerySchema.parse(req.query);
      const library = await service.getLibrary(authenticatedUserId(req), query);
      return sendSuccess(res, 200, library);
    },

    async getStats(req: Request, res: Response) {
      const stats = await service.getStats(authenticatedUserId(req));
      return sendSuccess(res, 200, { stats });
    },

    async updateGameStatus(req: Request, res: Response) {
      const { gameId } = libraryGameIdParamSchema.parse(req.params);
      const input = updateLibraryGameSchema.parse(req.body);
      const entry = await service.updateGameStatus(authenticatedUserId(req), gameId, input);
      return sendSuccess(res, 200, { entry });
    },

    async removeGame(req: Request, res: Response) {
      const { gameId } = libraryGameIdParamSchema.parse(req.params);
      const result = await service.removeGame(authenticatedUserId(req), gameId);
      return sendSuccess(res, 200, result);
    },
  };
}
