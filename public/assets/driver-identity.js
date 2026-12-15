// Explicit driver aliases managed in Site Manager. Raw results are retained.
const aliases = {"JON-PUZEY":{"driverKey":"JONATHAN-PUZEY","displayName":"Jonathan Puzey","profileName":"Jonathan Puzey"},"ED-SCOTT":{"driverKey":"EDWARD-SCOTT","displayName":"Edward Scott","profileName":"Edward Scott"},"ROB-WEST":{"driverKey":"ROBERT-WEST","displayName":"Robert West","profileName":"Robert West"},"THOMAS-SPENCER-JENKINS":{"driverKey":"TOM-JENKINS","displayName":"Tom Jenkins","profileName":"Tom Jenkins"},"CHRISTOPHER-LEONARD":{"driverKey":"CHRIS-LEONARD","displayName":"Chris Leonard","profileName":"Chris Leonard"},"PAUL-CURTIS": {"driverKey": "BRUCE", "displayName": "Paul \"Bruce\" Curtis", "profileName": "Paul \"Bruce\" Curtis"}, "PAUL-BRUCE-CURTIS": {"driverKey": "BRUCE", "displayName": "Paul \"Bruce\" Curtis", "profileName": "Paul \"Bruce\" Curtis"}, "BOBTECH": {"driverKey": "BOBTECH", "displayName": "Bob \"Bobtech\" Gelstharp", "profileName": "Bob \"Bobtech\" Gelstharp"}, "BOB-GELSTHARP": {"driverKey": "BOBTECH", "displayName": "Bob \"Bobtech\" Gelstharp", "profileName": "Bob \"Bobtech\" Gelstharp"}, "BOB-BOBTECH-GELSTHARP": {"driverKey": "BOBTECH", "displayName": "Bob \"Bobtech\" Gelstharp", "profileName": "Bob \"Bobtech\" Gelstharp"}, "NATHAN-NOTLEY-NATHAN-NOTLEY": {"driverKey": "NATHAN-NOTLEY", "displayName": "NATHAN NOTLEY", "profileName": "Nathan Notley"}, "BRUCE": {"driverKey": "BRUCE", "displayName": "Paul \"Bruce\" Curtis", "profileName": "Paul \"Bruce\" Curtis"}};

export const canonicalDriverKey = key => aliases[key]?.driverKey || key;
const names = Object.fromEntries(Object.values(aliases).map(a => [a.driverKey,a.profileName || a.displayName]));
export const canonicalDriverName = (key,name) => names[canonicalDriverKey(key)] || name;
export function mergeDriverRows(rows, identity) {
 const result=[], merged=new Map();
 for(const row of rows){
  const key=canonicalDriverKey(row.driverKey);
  if(!names[key]){result.push(row);continue;}
  const canonical={...row,driverKey:key,driverName:canonicalDriverName(key,row.driverName)};
  const id=identity(canonical);
  if(!merged.has(id) || row.driverKey===key) merged.set(id,canonical);
 }
 return [...result,...merged.values()];
}
