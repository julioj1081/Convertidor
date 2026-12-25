import layout1 from "./1. JSON_TO_MODEL.txt?raw"
import layout2 from "./2. TXT_TABLE_SQL_TO_JSON.txt?raw"
import layout3 from "./3. TXT_TABLE_SQL_TO_SQL.txt?raw"
import layout4 from "./4. TXT_TABLE_SQL_TO_JSON_OR_MODEL.txt?raw"

export const examplesByMode: Record<string, string> = {
  "json-to-cs": layout1,
  "json-to-ts": layout2,
  "txt-table-to-sql": layout3,
  "txt-sql-to-json-cs": layout4,
}
