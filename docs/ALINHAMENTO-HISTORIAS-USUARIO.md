# Alinhamento das histórias de usuário

## Finalidade

Este documento registra como o protótipo foi atualizado a partir das histórias de usuário HU001, HU002 e HU005 e dos apontamentos da equipe de requisitos. Ele serve como ponte entre a demonstração visual e a implementação institucional.

## HU001 Inscrição de município

- A entrada do serviço é feita pelo Login Único gov.br. O perfil e o escopo não são escolhidos pelo usuário na tela inicial; na produção, são retornados pela integração com o S2ID.
- A jornada municipal possui quatro etapas: Identificação, Comprovação, Manifestação e Confirmação e efetivação.
- O município é preenchido como referência do processo; o nome do responsável é identificado pela sessão gov.br e não deve ser editável.
- A função ou cargo do responsável é um campo próprio, separado do nome.
- O ato formal de designação do representante é obrigatório e deve ser versionado junto ao cadastro.
- A comprovação da existência de área de risco é obrigatória, preferencialmente em pacote ZIP.
- O atesto aparece somente na etapa de Manifestação e somente para município indicado pela União ou pelo Estado.
- A confirmação gera protocolo único, efetiva automaticamente o cadastro, informa o envio do e-mail e libera o painel de obrigações.

## HU002 Alterar responsável pelo cadastro

- O novo responsável acessa com sua identidade gov.br; a necessidade de alteração é identificada pelo S2ID.
- A tela apresenta o novo nome preenchido pela identidade autenticada, a função/cargo em campo editável e exige novo ato formal de designação.
- A alteração não cria um novo cadastro municipal nem altera a situação “Cadastro efetivado”.
- O protocolo original é mantido. A alteração cria nova versão dos dados e dos documentos, preservando o histórico e a data da primeira inscrição.
- Após a confirmação, o novo responsável recebe a notificação e acessa imediatamente os documentos e obrigações já existentes.

## HU005 Gestão de indicações

- Somente usuários autorizados com perfil Estadual ou Federal acessam a gestão de indicações.
- O perfil Estadual visualiza os municípios da UF autorizada; o perfil Federal pode consultar e filtrar a abrangência nacional autorizada.
- A origem da indicação, a fonte, a versão da lista e a data de referência devem ser armazenadas.
- A indicação permanece como atributo separado da situação cadastral e não equivale a cadastro efetivado.
- Municípios indicados podem iniciar a inscrição, mas ficam sujeitos à manifestação prévia quando a indicação for da União ou do Estado.
- A lista autorizada pode ser exportada em CSV e deve alimentar a consulta pública, sem exposição de dados pessoais ou escopos restritos.

## Decisões refletidas nesta demonstração

1. Não há seleção de perfil antes do login. O botão “Entrar com gov.br” é a porta de entrada única.
2. A demonstração usa uma identidade municipal simulada por padrão. Para inspeção técnica das telas autorizadas, a equipe pode abrir `?perfil=estadual`, `?perfil=federal` ou `?perfil=controle`; esses parâmetros são atalhos de protótipo e não representam autorização real.
3. O formulário municipal exibe separadamente “Nome do responsável” e “Função/cargo”.
4. O nome é somente leitura e a função/cargo é obrigatória para avançar.
5. A regra de efetivação automática permanece: não existe etapa de envio para análise no fluxo apresentado.

## Fontes de requisitos

- `CADASTRO NACIONAL_HU001 - Inscrição de Município.docx`
- `CADASTRO NACIONAL_HU002 - Alterar Responsável pelo Cadastro.docx`
- `CADASTRO NACIONAL_HU005 - Gestão das Indicações de Municípios.docx`
- Apontamentos de requisitos encaminhados por Carlos Jorge P. Caldas.

As regras jurídicas e os parâmetros técnicos finais devem ser homologados pelas áreas responsáveis antes da implantação.
