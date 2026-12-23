import type { Express, Request, Response } from "express";
import { createServer } from "../server";

let appPromise: Promise<Express> | null = null;

export default async function handler(req: Request, res: Response) {
  appPromise ||= createServer();
  const app = await appPromise;
  return app(req, res);
}
