# Comandos do Projeto (Windows / PowerShell)

## 1) Deploy para GitHub (genérico - recomendado)
Usa quando você quer subir **todas** as alterações do repo e não esquecer arquivos (imagens, favicon, etc).

```powershell
cd "E:\Site & Lead\site\site - site&lead"
git status --short
git add -A
git commit -m "Atualizações"
git push origin main
```

## 2) Deploy para GitHub (arquivo específico)
Usa quando você quer subir **só um arquivo**.

```powershell
cd "E:\Site & Lead\site\site - site&lead"
git add server/routes.ts
git commit -m "Add admin blog seed endpoint"
git push origin main
```

## 3) Espelhamento de dados do banco local (SQLite) para banco online (Postgres / Railway)
Usa para migrar configurações/posts do `sqlite.db` local para o banco online.

### Importante
- Rode do seu PC local (não no Railway).
- Use a **DATABASE_URL pública do Postgres** (não `*.railway.internal`).
- Se usar `railway.internal`, não conecta do seu PC.

```powershell
cd "E:\Site & Lead\site\site - site&lead"
$env:DATABASE_URL='COLE_AQUI_A_DATABASE_URL_PUBLICA_DO_POSTGRES_RAILWAY'
node ".\node_modules\tsx\dist\cli.mjs" ".\scripts\migrate-sqlite-to-postgres.ts"
```

## 4) Reiniciar servidor local (porta 5001)
Usa no dia a dia para subir o projeto localmente.

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Get-NetTCPConnection -LocalPort 5001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
cd "E:\Site & Lead\site\site - site&lead"
$env:PORT=5001
.\start_dev.ps1
```

## 5) Reiniciar servidor local (quando der erro do `better-sqlite3`)
Use quando trocar de versão do Node (ex.: 22 -> 24) e aparecer erro de módulo compilado.

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Get-NetTCPConnection -LocalPort 5001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
cd "E:\Site & Lead\site\site - site&lead"
npm rebuild better-sqlite3
$env:PORT=5001
.\start_dev.ps1
```

## 6) Verificar posts no banco local (SQLite)
Usa para confirmar se os posts existem no `sqlite.db` local (quando a UI parecer vazia).

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
cd "E:\Site & Lead\site\site - site&lead"
node -e "const Database=require('better-sqlite3'); const db=new Database('sqlite.db'); console.log('count', db.prepare('select count(*) as c from blog_posts').get()); console.log('status', db.prepare('select status, count(*) as c from blog_posts group by status').all());"
```

## 7) Corrigir coluna faltando no SQLite local (`cover_image_alt`)
Usa quando a API local quebrar com erro:
`no such column: "cover_image_alt"`

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
cd "E:\Site & Lead\site\site - site&lead"
node -e "const Database=require('better-sqlite3'); const db=new Database('sqlite.db'); const cols=db.prepare('PRAGMA table_info(blog_posts)').all().map(c=>c.name); if(!cols.includes('cover_image_alt')){ db.prepare('ALTER TABLE blog_posts ADD COLUMN cover_image_alt TEXT').run(); console.log('OK: added blog_posts.cover_image_alt'); } else { console.log('OK: cover_image_alt already exists'); }"
```

## 8) `db:push` (usar no Railway/Postgres)
Usa para aplicar mudanças de schema no banco online.

```bash
npm run db:push
```

### Observação
- No **SQLite local**, `db:push` pode falhar com erro de índice já existente (`...already exists`).
- Nesse caso, use o ajuste manual do item **7** e siga o trabalho local.

## 9) Checklist rápido de deploy Railway (para lembrar)
- **Build Command**
```bash
npm install && npm run build
```
- **Start Command**
```bash
npm start
```
- Depois do deploy com mudança de schema:
```bash
npm run db:push
```

