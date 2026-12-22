<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Llama;

use App\Shared\Application\TextGeneratorInterface;
use Exception;
use GuzzleHttp\Client;
use GuzzleHttp\Exception\GuzzleException;
use Psr\Log\LoggerInterface;

use function json_decode;

class LlamaTextGenerator implements TextGeneratorInterface
{
    private Client $httpClient;
    private LoggerInterface $logger;

    public function __construct(string $llamaHost, private string $llamaModel, ?LoggerInterface $logger = null)
    {
        $this->httpClient = new Client(['base_uri' => $llamaHost, 'timeout' => 60.0]);
        $this->logger = $logger;
    }

    public function generate(string $prompt): ?string
    {
        try {
            $response = $this->httpClient->post('/v1/chat/completions', [
                'json' => [
                    'model' => $this->llamaModel,
                    'messages' => [
                        ['role' => 'user', 'content' => $prompt],
                    ],
                    'stream' => false,
                ],
            ]);

            $body = json_decode($response->getBody()->getContents(), true);

            return $body['choices'][0]['message']['content'] ?? null;
        } catch (Exception $e) {
            $this->logger?->error('Error connecting to llama server: ' . $e->getMessage());

            return null;
        } catch (GuzzleException $e) {
            $this->logger?->error('Error connecting to llama server: ' . $e->getMessage());

            return null;
        }
    }
}