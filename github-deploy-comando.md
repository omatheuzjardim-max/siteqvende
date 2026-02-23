cd "E:\Site & Lead\site\site - site&lead"
git add server/routes.ts
git commit -m "Add admin blog seed endpoint"
git push origin main

imagens:
git add client/public
git commit -m "Atualiza imagens do site"
git push origin main


COMANDO PARA FAZER ESPELHAMENTO DE CONFIGURAÇÃO DO BACKEND - BANCO OFF PRO BANCO ONLINE


 cd "E:\Site & Lead\site\site - site&lead"
>> $env:DATABASE_URL='postgresql://postgres:DbhaJpTYDBFwHryidUfarVqrQVhFhsne@postgres.railway.internal:5432/railway'                                                          
>> node ".\node_modules\tsx\dist\cli.mjs" ".\scripts\migrate-sqlite-to-postgres.ts"