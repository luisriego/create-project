<?php

declare(strict_types=1);

namespace App\Context\User\Infrastructure\Symfony\Normalizer;

use App\Context\User\Domain\User;
use Symfony\Component\Serializer\Normalizer\NormalizerInterface;

class UserNormalizer implements NormalizerInterface
{
    /**
     * @param User $object
     */
    public function normalize($object, ?string $format = null, array $context = []): array
    {
        return [
            'id' => $object->id(),
            'name' => $object->name(),
            'lastName' => $object->lastName(),
            'gender' => $object->gender(),
            'phoneNumber' => $object->phoneNumber(),
            'email' => $object->getEmail(),
            'roles' => $object->getRoles(),
            'isActive' => $object->isActive(),
            'createdAt' => $object->createdAt()?->format('Y-m-d H:i:s'),
            'updatedAt' => $object->updatedAt()?->format('Y-m-d H:i:s'),
            'avatar' => $object->avatar(),
        ];
    }

    public function supportsNormalization($data, ?string $format = null): bool
    {
        return $data instanceof User;
    }
}
