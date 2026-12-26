import { Pool } from "pg";
import { DB_URL } from "./config";

export const pool = new Pool({ connectionString: DB_URL, max: 8, application_name: "formkit-server" });
