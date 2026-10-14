# Engenho Log Intelligence

**Inteligência para encontrar o que o estoque não mostra.**  
Produto da Engenho Soft para auditoria logística e investigação de divergências de estoque.

> MVP demonstrativo. Os cartões e ocorrências que acompanham o produto são exemplos identificados como demonstração; importe seus próprios CSV/XLSX para analisar dados do arquivo. Não há conexão ativa com SAP/TOTVS nem escrita de volta em ERP. Nesta versão, arquivos e ocorrências ficam no armazenamento local do navegador.

## Executar o frontend

Requer Node.js 20+ e npm.

```bash
npm install
npm run dev
```

Abra o endereço local impresso pelo Vite. Para validar o bundle:

```bash
npm run build
```

## Fluxo de importação

1. Abra **Importações** e escolha um CSV ou XLSX (até 15 MB e 50.000 linhas).
2. Confira o mapeamento sugerido. SKU e quantidade são obrigatórios; os demais campos podem variar conforme o ERP.
3. Revise as linhas válidas, registros incompletos e possíveis duplicidades.
4. Leia as regras, revise as evidências e confirme manualmente para guardar o resultado neste navegador.
5. Investigue as ocorrências, registre comentários ou altere status. Exporte o relatório detalhado em CSV.

O motor inicial sinaliza SKU/quantidade ausentes ou inválidos, saldo negativo, SKU/almoxarifado duplicados, data ausente e valor unitário negativo. Duplicidades são alertas para conferência, não remoções. A estimativa monetária considera somente saldo negativo com valor unitário conhecido e não é perda confirmada. O assistente usa regras locais e evidências carregadas; não há provedor LLM configurado.

## API e banco

A estrutura Spring Boot 3 / Java 21 inclui um endpoint `/api/v1/health`, Swagger/OpenAPI e migração Flyway inicial para empresas, usuários, almoxarifados, materiais, importações, movimentações, auditorias, ocorrências e histórico. Os endpoints de domínio e o fluxo de autenticação ainda não foram implementados; por segurança, a API nega rotas não configuradas. Isolamento multiempresa está representado por `company_id` no esquema, mas requer aplicação e testes de autorização antes de qualquer uso com dados de clientes.

Com Docker Compose (Docker Desktop):

```bash
docker compose up --build
```

- Frontend: `http://localhost:3000`
- API: `http://localhost:8080/api/v1/health`
- OpenAPI: `http://localhost:8080/swagger-ui.html`
- PostgreSQL: porta `5432`

Defina `DATABASE_PASSWORD` antes de iniciar em qualquer ambiente compartilhado. O valor padrão do Compose destina-se somente a desenvolvimento local. Não adicione credenciais ou chaves de LLM ao frontend ou ao repositório.

## Limitações atuais

- Login, gestão de perfis em execução, autorização multiempresa e endpoints de domínio: não disponíveis ainda.
- Persistência web: `localStorage` no dispositivo/navegador atual; não é um repositório SaaS multiusuário.
- IA generativa, XLSX/PDF de relatório e processamento assíncrono no servidor: não configurados; exportação CSV está disponível.
- O MVP analisa somente os dados fornecidos, recomenda investigação e nunca executa correções ou movimentações no ERP.
