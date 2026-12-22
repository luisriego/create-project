<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Persistence\Doctrine;

use App\Shared\Domain\AggregateRoot;
use App\Shared\Domain\Event\EventBus;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\Event\PostFlushEventArgs;
use Doctrine\ORM\Event\PreFlushEventArgs;
use Doctrine\ORM\Events;

#[AsDoctrineListener(event: Events::preFlush)]
#[AsDoctrineListener(event: Events::postFlush)]
final class DomainEventCollectorSubscriber
{
    private array $collectedEvents = [];

    public function __construct(private EventBus $eventBus) {}

    public function preFlush(PreFlushEventArgs $args): void
    {
        $uow = $args->getObjectManager()->getUnitOfWork();

        foreach ($uow->getIdentityMap() as $entitiesByClass) {
            foreach ($entitiesByClass as $entity) {
                $this->collectEventsFromEntity($entity);
            }
        }

        foreach ($uow->getScheduledEntityInsertions() as $entity) {
            $this->collectEventsFromEntity($entity);
        }
    }

    public function postFlush(PostFlushEventArgs $args): void
    {
        $eventsToDispatch = $this->collectedEvents;
        $this->collectedEvents = [];

        foreach ($eventsToDispatch as $domainEvent) {
            $this->eventBus->publish($domainEvent);
        }
    }

    private function collectEventsFromEntity(object $entity): void
    {
        if (!$entity instanceof AggregateRoot) {
            return;
        }

        foreach ($entity->pullDomainEvents() as $domainEvent) {
            $this->collectedEvents[] = $domainEvent;
        }
    }
}
