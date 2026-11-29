import type { Request, Response } from "express";
import { getGameDetails, listGames, listGenres, type RawgCatalogueService } from "../services/rawg.service.js";
import {
  gameIdParamSchema,
  gameSearchQuerySchema,
  gamesQuerySchema,
  genresQuerySchema,
} from "../validation/games.schemas.js";
import { sendSuccess } from "../utils/api-response.js";

export type GamesControllerService = Pick<RawgCatalogueService, "listGames" | "getGameDetails" | "listGenres">;

export function createGamesController(service: GamesControllerService = { listGames, getGameDetails, listGenres }) {
  return {
    async getGames(req: Request, res: Response) {
      const query = gamesQuerySchema.parse(req.query);
      return sendSuccess(res, 200, await service.listGames(query));
    },

    async searchGames(req: Request, res: Response) {
      const query = gameSearchQuerySchema.parse(req.query);
      const { q, ...filters } = query;
      return sendSuccess(res, 200, await service.listGames({ ...filters, search: q }));
    },

    async getGame(req: Request, res: Response) {
      const { id } = gameIdParamSchema.parse(req.params);
      return sendSuccess(res, 200, await service.getGameDetails(id));
    },

    async getGenres(req: Request, res: Response) {
      const query = genresQuerySchema.parse(req.query);
      return sendSuccess(res, 200, await service.listGenres(query));
    },
  };
}
