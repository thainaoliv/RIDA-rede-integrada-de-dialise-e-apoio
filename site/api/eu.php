<?php
declare(strict_types=1);

// Diz quem está logado. As telas do sistema perguntam aqui antes de abrir.
require __DIR__ . '/comum.php';

exigirMetodo('GET');
responder(exigirConta());
