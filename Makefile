.PHONY: docker docker-ghost docker-down docker-logs

# For working on the code. To run PayGlue, use "docker compose up -d --build".
DEV = docker compose -f docker-compose.dev.yml

docker:
	$(DEV) up -d --build

docker-ghost:
	$(DEV) --profile ghost up -d --build

docker-down:
	$(DEV) --profile ghost down

docker-logs:
	$(DEV) --profile ghost logs -f
