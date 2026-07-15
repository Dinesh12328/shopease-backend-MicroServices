package com.shopease.user.api;

import com.shopease.user.domain.UserAccount;
import com.shopease.user.domain.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class UserController {
    private final UserRepository repository;

    public UserController(UserRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/profile")
    UserResponse profile(@RequestHeader(name = "X-User-Id", defaultValue = "1") Long userId) {
        return repository.findById(userId)
            .map(UserResponse::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    @GetMapping("/users")
    List<UserResponse> all() {
        return repository.findAll().stream().map(UserResponse::from).toList();
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    UserResponse create(@Valid @RequestBody CreateUserRequest request) {
        return UserResponse.from(repository.save(new UserAccount(request.name(), request.email())));
    }

    public record CreateUserRequest(
        @NotBlank String name,
        @Email @NotBlank String email) {
    }

    public record UserResponse(Long id, String name, String email) {
        static UserResponse from(UserAccount user) {
            return new UserResponse(user.getId(), user.getName(), user.getEmail());
        }
    }
}
