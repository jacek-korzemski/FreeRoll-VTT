<?php

namespace App\Exceptions;

use RuntimeException;

class VttSourceMissingException extends RuntimeException
{
    public static function make(string $sourcePath, string $engine = 'mode_1'): self
    {
        $expected = $engine === 'mode_2'
            ? 'index.php, api.php, app/index.js, widgets/dice.html'
            : 'index.php, assets/index.js, backend/vendor/autoload.php';

        return new self(
            'Brak paczki VTT ('.$engine.', oczekiwane: '.$expected.'). Ścieżka: '.$sourcePath
        );
    }
}
