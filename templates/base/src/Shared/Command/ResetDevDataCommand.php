<?php

declare(strict_types=1);

namespace App\Shared\Command;

use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

use function array_map;
use function count;
use function implode;
use function sprintf;

#[AsCommand(
    name: 'app:dev:reset-data',
    description: 'Dev utility to wipe all application data (keeps migration versions).',
)]
final class ResetDevDataCommand extends Command
{
    public function __construct(
        private readonly Connection $connection,
        #[Autowire('%kernel.environment%')]
        private readonly string $appEnv,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this
            ->addOption(
                'force',
                'f',
                InputOption::VALUE_NONE,
                'Execute without interactive guard.',
            );
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $force = (bool) $input->getOption('force');

        if ($this->appEnv !== 'dev') {
            $io->error(sprintf(
                'This command is only allowed in APP_ENV=dev. Current environment: "%s".',
                $this->appEnv,
            ));

            return Command::FAILURE;
        }

        if (!$force) {
            $io->warning('Safety guard: command requires --force to run.');
            $io->note('Example: php bin/console app:dev:reset-data --force');

            return Command::SUCCESS;
        }

        $io->title('Reset dev data');

        /** @var list<string> $tables */
        $tables = $this->connection->fetchFirstColumn($this->listApplicationTablesSql());

        if ($tables === []) {
            $io->success('No tables found to truncate.');

            return Command::SUCCESS;
        }

        $this->truncateTables($tables);

        $io->success(sprintf(
            'All data wiped. Truncated %d tables (keeping doctrine_migration_versions).',
            count($tables),
        ));

        return Command::SUCCESS;
    }

    private function listApplicationTablesSql(): string
    {
        $platform = $this->connection->getDatabasePlatform()->getName();

        if ('postgresql' === $platform) {
            return "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'doctrine_migration_versions' ORDER BY tablename";
        }

        return "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name <> 'doctrine_migration_versions' ORDER BY table_name";
    }

    /**
     * @param list<string> $tables
     */
    private function truncateTables(array $tables): void
    {
        $isPostgresql = 'postgresql' === $this->connection->getDatabasePlatform()->getName();

        $quoted = array_map(
            static fn (string $table): string => $isPostgresql ? '"' . $table . '"' : '`' . $table . '`',
            $tables,
        );

        $sql = $isPostgresql
            ? sprintf('TRUNCATE TABLE %s RESTART IDENTITY CASCADE', implode(', ', $quoted))
            : sprintf('TRUNCATE TABLE %s', implode(', ', $quoted));

        $this->connection->executeStatement($sql);
    }
}