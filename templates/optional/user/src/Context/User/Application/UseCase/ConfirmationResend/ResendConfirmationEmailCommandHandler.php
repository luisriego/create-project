<?php

declare(strict_types=1);

namespace App\Context\User\Application\UseCase\ConfirmationResend;

use App\Context\User\Application\Service\UserMailerInterface;
use App\Context\User\Domain\UserRepository;
use App\Shared\Application\CommandHandler;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

final readonly class ResendConfirmationEmailCommandHandler implements CommandHandler
{
    public function __construct(
        private UserRepository $userRepository,
        private UserMailerInterface $userMailer,
    ) {}

    /**
     * @throws TransportExceptionInterface
     */
    public function __invoke(ResendConfirmationEmailCommand $command): void
    {
        $user = $this->userRepository->findByEmail($command->email());

        // Do not reveal whether the email exists or the account is already active (avoid enumeration).
        if (null === $user || true === $user->isActive()) {
            return;
        }

        $user->refreshConfirmationToken();
        $this->userRepository->save($user, true);

        $this->userMailer->sendConfirmationEmail(
            $user->getEmail(),
            $user->getName(),
            $user->getId(),
            $user->getConfirmationToken(),
        );
    }
}
