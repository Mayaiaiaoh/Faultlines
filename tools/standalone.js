"use strict";
// Inline the same local assets, in page order, for offline play.
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const output = process.argv[2];
if (!output) throw Error("Specify the output HTML path");
const page = read("index.html")
  .replace('href="favicon.svg"', 'href="data:image/svg+xml;base64,'+Buffer.from(read("favicon.svg")).toString("base64")+'"')
  .replace(/<link rel="stylesheet" href="([^?"]+)(?:\?[^"]*)?">/, (_,file) => "<style>"+read(file).replaceAll("../assets/command.webp","data:image/webp;base64,"+fs.readFileSync(path.join(__dirname,"..","assets","command.webp")).toString("base64"))+"</style>")
  .replace(/<script src="([^?"]+)(?:\?[^"]*)?"><\/script>/g, (_,file) => "<script>\n"+read(file).replace(/<\/script/gi,"<\\/script")+"\n</script>");
if (page.includes("<script src=") || page.includes('rel="stylesheet"')) throw Error("External dependencies remain");
fs.writeFileSync(output,page);
