<?php

declare(strict_types=1);

namespace App\Context\User\Infrastructure\Persistence\Doctrine;

use App\Context\User\Domain\User;
use App\Context\User\Domain\UserRepository;
use App\Shared\Domain\Exception\ResourceNotFoundException;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

use function mb_strtolower;
use function trim;

class DoctrineUserRepository extends ServiceEntityRepository implements UserRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, User::class);
    }

    public function save(User $user, bool $flush): void
    {
        $this->getEntityManager()->persist($user);

        if ($flush) {
            $this->getEntityManager()->flush();
        }
    }

    public function findOneByIdOrFail(string $id): User
    {
        if (null === $user = $this->findOneBy(['id' => $id])) {
            throw ResourceNotFoundException::createFromClassAndId(User::class, $id);
        }

        return $user;
    }

    public function findOneById(string $id): ?User
    {
        return $this->findOneBy(['id' => $id]);
    }

    public function findByEmail(string $email): ?User // Changed return type to ?User
    {
        $normalized = mb_strtolower(trim($email));

        return $this->createQueryBuilder('u')
            ->where('LOWER(u.email) = :email')
            ->setParameter('email', $normalized)
            ->setMaxResults(1)
            ->getQuery()
            ->getOneOrNullResult();
    }

    public function hasAdmin(): bool
    {
        $result = $this->getEntityManager()->getConnection()->fetchOne(
            'SELECT 1 FROM users WHERE CAST(roles AS TEXT) LIKE :role LIMIT 1',
            ['role' => '%"' . User::ROLE_ADMIN . '"%'],
        );

        return false !== $result;
    }
}
