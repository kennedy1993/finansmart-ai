# Operacao Azure pelo Cloud Shell

Este roteiro prepara um piloto do FinanSmart AI no Azure for Students. Os comandos de provisionamento abaixo sao para execucao manual no Azure Cloud Shell; nenhum recurso e criado ao ler este documento.

## Arquitetura inicial

- **Azure Container Apps (Consumption)** para o app Node, na regiao `brazilsouth`.
- **Azure Database for PostgreSQL Flexible Server 16**, com SKU a confirmar no preflight, 32 GiB e backup automatico com retencao de 7 dias.
- **Log Analytics** para os logs do ambiente, com retencao inicial de 30 dias.
- **Hostname gerenciado pelo Azure** e HTTPS do Container Apps no piloto. Um dominio proprio fica para uma etapa posterior.
- Uma replica maxima no piloto. Os limites de requisicoes atuais sao mantidos em memoria e nao sao compartilhados entre replicas.

Esta e uma configuracao de piloto, nao uma garantia de disponibilidade de producao. O PostgreSQL continua gerando custo mesmo quando o app escala a zero. Azure for Students usa credito limitado; ao esgotar, a assinatura pode ser suspensa. O credito nao torna estes recursos permanentemente gratuitos.

## 1. Preflight sem criar recursos

Abra Bash no Azure Cloud Shell e confira a assinatura ativa:

```bash
az account show --query "{subscription:name,state:state,id:id}" -o table
```

Confirme o registro dos provedores usados:

```bash
for provider in Microsoft.App Microsoft.DBforPostgreSQL Microsoft.ContainerRegistry Microsoft.OperationalInsights Microsoft.Insights; do
  printf "%s: " "$provider"
  az provider show --namespace "$provider" --query registrationState -o tsv
done
```

Liste os SKUs disponiveis na regiao e escolha um que apareca no resultado:

```bash
az postgres flexible-server list-skus --location brazilsouth \
  --query "[].{name:name,tier:tier}" -o table
```

Nao presuma que `Standard_B1ms` esta disponivel. Na verificacao atual do Cloud Shell, a listagem nao mostrou esse SKU nem a tier Burstable; confirme a disponibilidade e o preco antes de escolher o banco. Se so houver SKUs mais caros que o credito comporta, nao crie o servidor.

Antes de provisionar, estime **todos** os recursos na [Calculadora de Precos do Azure](https://azure.microsoft.com/pricing/calculator/) para Brazil South e confira os limites de gasto na assinatura. A disponibilidade do SKU e a estimativa de compute nao representam o custo total: entram tambem armazenamento, logs, registry e transferencia. Um alerta de orcamento avisa, mas nao interrompe os recursos.

## 2. Provisionamento (gera custos)

Execute esta etapa somente depois de revisar a estimativa e confirmar o saldo de credito. Use nomes globais unicos para o servidor PostgreSQL e o registry. Nao habilite acesso a partir de **todos** os servicos Azure.

1. Crie um Resource Group em `brazilsouth`.
2. Crie um workspace Log Analytics e um ambiente Container Apps ligado a ele.
3. Leia `properties.outboundIpAddresses` do ambiente Container Apps. Use cada endereco retornado como regra individual de firewall do PostgreSQL. Reconsulte e atualize as regras se o ambiente for recriado.
4. Crie PostgreSQL Flexible Server 16 com o SKU escolhido no preflight, 32 GiB, `--backup-retention 7`, `--geo-redundant-backup Disabled` e `--public-access None`; depois adicione somente as regras de firewall dos IPs de saida do ambiente. `None` nao e uma regra que libera a Internet. Nao use `All` nem `0.0.0.0`.
5. Crie o banco `finansmart` e publique a imagem do app em um Azure Container Registry. Prefira autenticacao do registry por identidade gerenciada, com permissao `AcrPull`, em vez de habilitar a conta administrativa do ACR.
6. Configure os segredos do Container App pelo armazenamento de secrets do servico: `DATABASE_URL`, `BREVO_API_KEY`, `EMAIL_FROM` e, se usados, `GROQ_API_KEY`, `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET`. Nunca passe valores reais em arquivos versionados ou em argumentos colados no historico do shell. Use `sslmode=require` na URL do PostgreSQL.
7. Configure `APP_BASE_URL` com o FQDN do app e `COOKIE_SECURE=true`; habilite ingress externo somente depois de banco e segredos estarem configurados. Use `TRUST_PROXY=true` apenas porque o Container Apps e o proxy confiavel na frente do servidor.
8. Configure verificacoes HTTP de inicializacao/disponibilidade em `/healthz`, porta 3000, e mantenha maximo de uma replica ate que os limitadores em memoria sejam substituidos por armazenamento compartilhado.

O PostgreSQL fica com endpoint publico restrito por firewall, nao com porta liberada para a Internet. Isso e uma escolha de piloto: uma topologia privada com VNet e DNS privado pode ser adotada depois, com mais configuracao e custo.

## 3. HTTPS e dominio

No piloto, use o FQDN gerado para o Container App; o Azure fornece TLS para esse hostname. Nao compre nem configure `appfinanceiro.com.br` sem confirmar que o dominio esta disponivel e registrado em seu nome.

Quando houver dominio proprio, associe um subdominio ao Container App, publique os registros DNS que o Azure indicar (incluindo a validacao TXT) e habilite o certificado gerenciado. Teste renovacao e redirecionamento HTTP para HTTPS antes de compartilhar o dominio.

## 4. Monitoramento e alertas

Envie os logs do Container Apps ao workspace Log Analytics e comece com retencao de 30 dias. Depois do deploy, valide `/healthz` externamente e confira logs de inicializacao, falhas de conexao ao banco e respostas 5xx.

Configure alertas no Azure Monitor para:

- indisponibilidade/erros HTTP do app;
- CPU, armazenamento e conexoes do PostgreSQL;
- orcamento e consumo do credito Azure for Students.

Defina um grupo de acao com e-mail que voce monitora. Alertas de custo nao sao um limite rigido, portanto revise o consumo regularmente e desligue recursos de teste quando nao estiverem em uso. Evite registrar tokens, senhas, URLs de conexao, e-mails ou dados financeiros nos logs.

## 5. Backups e teste de restauracao

O backup automatico do Flexible Server deve manter pelo menos 7 dias de retencao. PITR restaura para **um novo servidor** e pode gerar custo adicional. Agende o teste em uma janela controlada; nao sobrescreva o servidor original.

Exemplo de restauracao pontual pelo Cloud Shell:

```bash
az postgres flexible-server restore \
  --resource-group "$RESOURCE_GROUP" \
  --name "$RESTORE_SERVER" \
  --source-server "$POSTGRES_SERVER" \
  --restore-time "$RESTORE_TIME"
```

Defina `RESTORE_TIME` em formato ISO-8601 UTC para um horario dentro dos ultimos 7 dias; escolha um `RESTORE_SERVER` novo. Aguarde o novo servidor ficar pronto, adicione temporariamente o IP do Cloud Shell ao firewall desse servidor restaurado e valide a conexao TLS. Com `psql`, confira que `schema_migrations` e as tabelas esperadas existem e compare contagens agregadas com um registro operacional anterior; nao imprima nomes, e-mails ou valores financeiros. Remova a regra temporaria e, depois da validacao, exclua somente o servidor temporario:

```bash
az postgres flexible-server delete \
  --resource-group "$RESOURCE_GROUP" \
  --name "$RESTORE_SERVER" \
  --yes
```

Confirme cuidadosamente o nome antes de excluir. Nunca use o nome do servidor original como `RESTORE_SERVER`. Registre a data do exercicio, o ponto restaurado, o resultado e o tempo de recuperacao, sem incluir dados pessoais.

## 6. Validacao antes de abrir ao publico

Na raiz do repositorio:

```bash
npm test
npm run test:e2e
npm run build
```

O workflow do GitHub Actions tambem executa essas verificacoes. Os testes E2E simulam as respostas da API; eles nao substituem uma verificacao de smoke test no ambiente Azure apos o deploy.

As paginas legais ainda contem campos de contato e retencao que precisam ser preenchidos e revisados. Obtenha revisao juridica antes de aceitar usuarios externos. Verifique tambem o remetente na Brevo e teste confirmacao de e-mail e recuperacao de senha no hostname HTTPS final.

## Referencias Azure

- [Azure Container Apps - networking](https://learn.microsoft.com/azure/container-apps/networking)
- [Azure Container Apps - dominios e certificados gerenciados](https://learn.microsoft.com/azure/container-apps/custom-domains-managed-certificates)
- [PostgreSQL Flexible Server - rede publica e regras de firewall](https://learn.microsoft.com/azure/postgresql/network/concepts-networking-public)
- [Azure CLI - PostgreSQL Flexible Server](https://learn.microsoft.com/cli/azure/postgres/flexible-server)
