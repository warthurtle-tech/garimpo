# Montador de sites

Programa pequeno que roda **no seu computador** (não vai para o Docker). Ele pega os sites pedidos no Garimpo e manda o [T3 Code](https://github.com/pingdotgg/t3code) escrever cada um com a sua assinatura: Claude, Gemini (pelo Antigravity) ou ChatGPT (pelo Codex).

## Ligar

1. Deixe o T3 Code aberto, com as três contas conectadas.
2. Dê dois cliques em **Abrir montador**.
3. Na primeira vez, aperte Enter no endereço (ele acha o Garimpo deste computador) e cole a chave criada em Conexões → IA → Como ligar o montador.

Deixe a janela aberta. Fechou, os pedidos esperam na fila do Garimpo.

## O que ele faz no T3 Code

- Cria o projeto "Sites do Garimpo", na pasta `garimpo-sites` do seu usuário.
- Deixa **só esse projeto** no modo mais restrito (Supervised), sem navegador: a IA olha as fotos e escreve. Se pedir permissão para outra coisa, o pedido dela não é aceito e o site vai para outra IA. O briefing tem texto vindo da internet, por isso o cuidado. Sem esse limite, o montador não pede site nenhum.
- Apaga as fotos de cada site da pasta quando termina. As conversas ficam no T3 Code.

A chave do montador só serve para pegar e entregar sites: não abre o resto da API. Ela fica em `servicos/montador/.local/config.json`.
