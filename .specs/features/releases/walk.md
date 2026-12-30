# A caminhada da versão 0.1.0, numa máquina limpa

Para quem: você, sozinho, sem ajuda de ninguém. Tempo: uns quinze minutos. Faça depois que o verificador avisar que
o rascunho da versão está pronto, e antes de publicar.

**O que precisa**: um Ubuntu 24.04 que nunca teve Rust nem compilador instalado. O jeito mais simples é um pendrive
"live" (Experimentar o Ubuntu) ou uma máquina virtual recém-criada. Não instale nada antes de começar.

Anote o que der errado com o número do passo. Se um passo falhar, pare e anote: não tente consertar.

| # | O que fazer | O que deve acontecer |
| --- | --- | --- |
| 1 | Abra a página de versões do projeto no navegador e baixe os dois arquivos do rascunho: `volterine-0.1.0-linux-x86_64.tar.xz` e `SHA256SUMS`. | Cerca de 136 MB. |
| 2 | Abra um terminal na pasta dos downloads e rode `sha256sum -c SHA256SUMS`. | Responde `OK` para o arquivo. |
| 3 | No gerenciador de arquivos, clique com o botão direito no `.tar.xz` e escolha "Extrair aqui". | Aparece a pasta `volterine-0.1.0`, com uns 590 MB. |
| 4 | Entre na pasta e dê dois cliques em `volterine`. Se em vez de abrir o programa o Ubuntu abrir um editor de texto ou não fizer nada, clique com o botão direito em `volterine` e escolha "Executar como um programa". **Anote qual dos dois aconteceu.** | A janela abre em poucos segundos, com o ícone do Volterine. |
| 4b | **Só se a janela não abrir**: no terminal, dentro da pasta, rode `./volterine` e copie a mensagem. | A mensagem diz em palavras o que falta e o comando que instala. Anote: isso decide se a 0.1.0 precisa de um `.deb`. |
| 5 | No cartão da primeira vez, aceite "Adicionar o Volterine ao menu de aplicativos". | O cartão some. |
| 6 | Crie um projeto novo chamado `rc`. Desenhe uma fonte de pulso, um resistor de 1 kΩ, um capacitor de 100 nF e o terra. | Rodapé: "No problems". |
| 7 | Rode um transiente. **Marque no relógio** quanto tempo passa até a primeira curva. | Aparece "Preparing the simulator, once (about 20 s)" e depois a curva. Anote o tempo. |
| 8 | Mude o resistor para 2 kΩ e rode de novo. Anote o tempo. | Uns poucos segundos, sem a frase do passo 7. |
| 9 | Abra "About". | Mostra 0.1.0, o commit do Piperine e a versão do compilador. |
| 10 | Feche o Volterine. Abra o menu de aplicativos do Ubuntu, procure "Volterine" e abra por lá. | Abre, com o ícone, e o projeto `rc` aparece na lista dos últimos. |
| 11 | Desligue a rede (Wi-Fi e cabo). Feche e abra o Volterine, abra o `rc`, mude um valor e rode. | Tudo funciona igual, sem nenhuma mensagem sobre rede. Ligue a rede de novo depois. |
| 12 | Desenhe mais um componente no `rc`, **não salve**, e mate o programa: no terminal, `pkill -9 volterine-window`. Abra de novo e abra o `rc`. | Pergunta se quer recuperar o que não foi salvo, com a hora. Aceite: o componente está lá. |
| 13 | Abra o exemplo do buck (o que você usa para testar; copie a pasta para a máquina) e rode o transiente dele. | Roda e mostra as curvas, como na sua máquina. |
| 14 | Feche o Volterine. Mova a pasta `volterine-0.1.0` para outro lugar (por exemplo, da pasta de downloads para a pasta pessoal). Abra pelo `volterine` de dentro dela, feche, e abra pelo menu. | Abre pelo menu do lugar novo. |
| 15 | Em Settings, olhe as pastas e os tamanhos; clique em "Empty the cache"; depois "Remove from the menu". | O cache volta a quase zero; o Volterine some do menu. |
| 16 | Apague a pasta `volterine-0.1.0`. | Não sobra nada do programa. Seus projetos continuam onde você os criou. |

**Se tudo passou**: diga "pode marcar a v0.1.0". A marca dispara a construção; quando o rascunho da 0.1.0 aparecer,
confira o passo 2 nele e publique.

**O que anotar sempre**, mesmo se tudo passar: os tempos dos passos 7 e 8, e qualquer coisa que você teve que
adivinhar.
